"""Slice 9 cases 1 to 9: the signed-in shipper's list of their own bookings."""

from datetime import timedelta
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext

from quotes.booking_service import book_quote
from quotes.contacts import clean_contact
from quotes.models import BookingStatus
from quotes.services import create_quotes
from quotes.tests.accounts_helpers import SignedInAPITestCase, make_user
from quotes.tests.quote_helpers import NOW, make_request, unit_fields
from quotes.tests.test_booking_api import AT_0930, DANA, MARCUS

URL = "/api/bookings/"
SIGN_IN = {"detail": "Sign in to continue."}
SUMMARY_FIELDS = {
    "id",
    "booking_number",
    "status",
    "carrier",
    "confirmation_total",
    "booked_at",
    "quote_request",
    "pickup_date",
    "origin",
    "destination",
    "items",
}


def contact(data):
    result, errors = clean_contact(data)
    assert not errors, errors
    return result


def book(owner, minutes: int = 0, status: str | None = None, **request_fields):
    """One booking for `owner`, booked `minutes` after AT_0930, optionally moved to `status`."""
    request = make_request(owner=owner, **request_fields)
    quote = create_quotes(request, NOW)[1]
    booked_at = AT_0930 + timedelta(minutes=minutes)
    booking = book_quote(quote, contact(DANA), contact(MARCUS), "", booked_at)
    if status == BookingStatus.CANCELLED:
        booking.mark_cancelled("changed plans", booked_at)
    elif status:
        booking.mark_status(status)
    return booking


class BookingListTests(SignedInAPITestCase):
    def setUp(self):
        self.anne = make_user("anne@example.com")
        self.ben = make_user("ben@example.com")
        self.client.force_authenticate(self.anne)

    def ids(self, response):
        return [row["id"] for row in response.json()["results"]]

    def test_case_1_only_my_bookings_newest_booked_first(self):
        first = book(self.anne, minutes=0)
        third = book(self.anne, minutes=20)
        second = book(self.anne, minutes=10)
        book(self.ben, minutes=5)
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(self.ids(response), [third.pk, second.pk, first.pk])
        self.assertEqual(response.json()["count"], 3)

    def test_case_1_ties_are_broken_by_id_newest_first(self):
        older = book(self.anne, minutes=0)
        newer = book(self.anne, minutes=0)
        self.assertEqual(self.ids(self.client.get(URL)), [newer.pk, older.pk])

    def test_case_1_a_shipper_with_no_bookings_gets_an_empty_page(self):
        book(self.ben)
        body = self.client.get(URL).json()
        self.assertEqual(body["count"], 0)
        self.assertEqual(body["results"], [])
        self.assertIsNone(body["next"])
        self.assertIsNone(body["previous"])

    def test_case_2_signed_out_is_401(self):
        self.client.force_authenticate(None)
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), SIGN_IN)

    def test_case_3_each_row_has_exactly_the_summary_fields_with_the_booking_values(self):
        booking = book(self.anne)
        row = self.client.get(URL).json()["results"][0]
        self.assertEqual(set(row), SUMMARY_FIELDS)
        quote = booking.quote
        self.assertEqual(row["id"], booking.pk)
        self.assertEqual(row["booking_number"], booking.booking_number)
        self.assertEqual(row["status"], "booked")
        self.assertEqual(row["carrier"], {"code": quote.carrier_code, "name": quote.carrier_name})
        self.assertEqual(Decimal(row["confirmation_total"]), quote.total)
        self.assertEqual(row["quote_request"], quote.quote_request_id)  # Slice 11, case 13
        self.assertEqual(row["pickup_date"], "2026-11-30")
        self.assertEqual(row["origin"], {"city": "Allen", "state": "TX"})
        self.assertEqual(row["destination"], {"city": "Dallas", "state": "TX"})
        self.assertTrue(row["booked_at"].startswith("2026-11-25T"))

    def test_slice_21_case_1_items_lists_the_units_with_type_quantity_and_weight_each(self):
        book(self.anne, units=[unit_fields(unit_type="pallet", quantity=1, weight_lb=1000)])
        row = self.client.get(URL).json()["results"][0]
        self.assertEqual(row["items"], [{"unit_type": "pallet", "quantity": 1, "weight_lb": 1000}])

    def test_slice_21_case_2_two_units_give_two_entries_and_nothing_private(self):
        book(
            self.anne,
            units=[
                unit_fields(unit_type="pallet", quantity=1, weight_lb=1200),
                unit_fields(
                    unit_type="crate", quantity=2, weight_lb=100, commodity_description="Secret"
                ),
            ],
        )
        book(self.ben, minutes=1, units=[unit_fields(unit_type="drum", quantity=9, weight_lb=5)])
        row = self.client.get(URL).json()["results"][0]
        self.assertEqual(len(self.client.get(URL).json()["results"]), 1)
        self.assertCountEqual(
            row["items"],
            [
                {"unit_type": "pallet", "quantity": 1, "weight_lb": 1200},
                {"unit_type": "crate", "quantity": 2, "weight_lb": 100},
            ],
        )
        self.assertNotIn("Secret", str(row))

    def test_case_3_the_row_has_no_contacts_events_or_bill_of_lading(self):
        book(self.anne)
        row = self.client.get(URL).json()["results"][0]
        for private in ("shipper_contact", "receiver_contact", "events", "bill_of_lading"):
            self.assertNotIn(private, row)

    def test_case_4_twenty_to_a_page_with_working_next_and_previous(self):
        for minute in range(23):
            book(self.anne, minutes=minute)
        first = self.client.get(URL).json()
        self.assertEqual(first["count"], 23)
        self.assertEqual(len(first["results"]), 20)
        self.assertIsNone(first["previous"])
        self.assertIn("page=2", first["next"])
        second = self.client.get(URL, {"page": 2}).json()
        self.assertEqual(len(second["results"]), 3)
        self.assertIsNone(second["next"])
        self.assertIsNotNone(second["previous"])
        self.assertEqual(self.client.get(URL, {"page": 3}).status_code, 404)

    def test_case_5_status_filter_returns_only_that_status(self):
        made = {
            status: book(self.anne, minutes=index, status=status)
            for index, status in enumerate(BookingStatus.values)
        }
        for status, booking in made.items():
            with self.subTest(status=status):
                body = self.client.get(URL, {"status": status}).json()
                self.assertEqual([row["id"] for row in body["results"]], [booking.pk])
                self.assertEqual(body["results"][0]["status"], status)
        self.assertEqual(self.client.get(URL).json()["count"], len(BookingStatus.values))

    def test_case_5_an_empty_status_value_means_no_filter(self):
        book(self.anne)
        self.assertEqual(self.client.get(URL, {"status": ""}).json()["count"], 1)

    def test_case_6_an_unknown_status_is_400_naming_the_allowed_values(self):
        response = self.client.get(URL, {"status": "lost"})
        self.assertEqual(response.status_code, 400)
        message = response.json()["status"][0]
        for allowed in BookingStatus.values:
            self.assertIn(allowed, message)

    def test_case_7_the_number_of_queries_does_not_grow_with_the_bookings(self):
        book(self.anne, minutes=0)
        with CaptureQueriesContext(connection) as one:
            self.client.get(URL)
        for minute in range(1, 6):
            book(self.anne, minutes=minute)
        with CaptureQueriesContext(connection) as six:
            self.client.get(URL)
        self.assertEqual(len(six), len(one))

    def test_case_8_another_shippers_bookings_never_appear_under_any_filter_or_page(self):
        theirs = book(self.ben, minutes=1, status=BookingStatus.DELIVERED)
        mine = book(self.anne, minutes=2, status=BookingStatus.DELIVERED)
        for params in ({}, {"status": "delivered"}, {"page": 1}):
            with self.subTest(params=params):
                body = self.client.get(URL, params).json()
                self.assertEqual([row["id"] for row in body["results"]], [mine.pk])
                self.assertNotIn(theirs.booking_number, str(body))
        self.client.force_authenticate(self.ben)
        self.assertEqual(self.ids(self.client.get(URL)), [theirs.pk])

    def test_case_9_the_list_cannot_be_written(self):
        for method in (self.client.post, self.client.put, self.client.patch, self.client.delete):
            with self.subTest(method=method.__name__):
                self.assertEqual(method(URL, {}, format="json").status_code, 405)
