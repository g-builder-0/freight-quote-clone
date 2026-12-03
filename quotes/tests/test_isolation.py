"""Slice 8 cases 6 to 10 and 13: sign in is required and each shipper sees only their own."""

from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APITestCase

from quotes.booking_service import book_quote, record_event
from quotes.contacts import clean_contact
from quotes.models import Booking, BookingStatus, QuoteRequest
from quotes.services import create_quotes
from quotes.tests.accounts_helpers import SignedInAPITestCase, make_user
from quotes.tests.quote_helpers import NOW, make_request
from quotes.tests.test_api import TODAY, request_payload
from quotes.tests.test_booking_api import AT_0930, DANA, MARCUS

SIGN_IN = {"detail": "Sign in to continue."}


def contact(data):
    result, errors = clean_contact(data)
    assert not errors, errors
    return result


class IsolationBase(APITestCase):
    """Anne owns a booked shipment; Ben is another shipper; the client starts signed out."""

    def setUp(self):
        self.anne = make_user("anne@example.com")
        self.ben = make_user("ben@example.com")
        patcher = mock.patch("quotes.serializers.get_now", side_effect=lambda: AT_0930)
        patcher.start()
        self.addCleanup(patcher.stop)
        today = mock.patch("quotes.serializers.get_today", return_value=TODAY)
        today.start()
        self.addCleanup(today.stop)
        self.request = make_request(owner=self.anne)
        self.quotes = create_quotes(self.request, NOW)
        self.quote = self.quotes[1]
        self.spare_quote = self.quotes[0]
        self.booking = book_quote(self.quote, contact(DANA), contact(MARCUS), "", AT_0930)

    def read_urls(self):
        booking = f"/api/bookings/{self.booking.pk}/"
        return [
            f"/api/quote-requests/{self.request.pk}/",
            f"/api/quote-requests/{self.request.pk}/quotes/",
            f"/api/quotes/{self.quote.pk}/",
            booking,
            booking + "bill-of-lading/",
            booking + "labels/",
            booking + "events/",
        ]

    def writes(self):
        """(label, call) pairs for the endpoints that change something, aimed at Anne's records."""
        body = {"shipper_contact": DANA, "receiver_contact": MARCUS}
        book_url = f"/api/quotes/{self.spare_quote.pk}/bookings/"
        quotes_url = f"/api/quote-requests/{self.request.pk}/quotes/"
        cancel_url = f"/api/bookings/{self.booking.pk}/cancel/"
        return [
            ("book", lambda c: c.post(book_url, body, format="json")),
            ("make quotes", lambda c: c.post(quotes_url)),
            ("cancel", lambda c: c.post(cancel_url, {"reason": "x"}, format="json")),
        ]


class SignedOutTests(IsolationBase):
    def test_case_6_every_record_endpoint_is_401_when_signed_out(self):
        for url in self.read_urls():
            response = self.client.get(url)
            self.assertEqual(response.status_code, 401, url)
            self.assertEqual(response.json(), SIGN_IN, url)
        self.assertEqual(self.client.get("/api/quote-requests/").status_code, 401)
        for label, call in self.writes():
            self.assertEqual(call(self.client).status_code, 401, label)
        created = self.client.post("/api/quote-requests/", request_payload(), format="json")
        self.assertEqual(created.status_code, 401)

    def test_case_6_nothing_changes_when_a_signed_out_write_is_refused(self):
        before = (QuoteRequest.objects.count(), Booking.objects.count())
        for _label, call in self.writes():
            call(self.client)
        self.client.post("/api/quote-requests/", request_payload(), format="json")
        self.assertEqual((QuoteRequest.objects.count(), Booking.objects.count()), before)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.BOOKED)

    def test_case_10_the_helpers_work_when_signed_out(self):
        self.assertEqual(self.client.get("/api/limits/").status_code, 200)
        unit = request_payload()["handling_units"][0]
        preview = self.client.post("/api/class-preview/", {
            "weight_lb": 500, "length_in": 48, "width_in": 40, "height_in": 48,
        }, format="json")  # fmt: skip
        self.assertEqual(preview.status_code, 200, preview.data)
        price = self.client.post("/api/price-preview/", {
            "origin_postal_code": "75002", "destination_postal_code": "60601",
            "origin_location_type": "business_dock", "destination_location_type": "business_dock",
            "handling_units": [unit],
        }, format="json")  # fmt: skip
        self.assertEqual(price.status_code, 200, price.data)

    def test_case_6_the_schema_page_is_still_served_when_signed_out(self):
        self.assertEqual(self.client.get("/api/schema/").status_code, 200)


class OwnerTests(IsolationBase):
    def test_the_owner_gets_the_normal_answers(self):
        self.client.force_authenticate(self.anne)
        for url in self.read_urls():
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_case_8_another_shipper_gets_404_for_every_read(self):
        self.client.force_authenticate(self.ben)
        for url in self.read_urls():
            response = self.client.get(url)
            self.assertEqual(response.status_code, 404, url)
            self.assertNotIn(self.booking.booking_number, response.content.decode(), url)

    def test_example_3_another_shipper_gets_404_for_every_write_and_nothing_changes(self):
        self.client.force_authenticate(self.ben)
        for label, call in self.writes():
            self.assertEqual(call(self.client).status_code, 404, label)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.BOOKED)
        self.assertEqual(Booking.objects.count(), 1)

    def test_case_8_the_answer_for_anothers_record_matches_the_answer_for_a_missing_one(self):
        self.client.force_authenticate(self.ben)
        theirs = self.client.get(f"/api/bookings/{self.booking.pk}/")
        missing = self.client.get("/api/bookings/99999/")
        self.assertEqual((theirs.status_code, theirs.json()), (missing.status_code, missing.json()))

    def test_case_9_the_list_holds_only_the_signed_in_shippers_requests(self):
        make_request(owner=self.ben)
        self.client.force_authenticate(self.ben)
        results = self.client.get("/api/quote-requests/").json()["results"]
        self.assertEqual(len(results), 1)
        self.assertNotIn(self.request.pk, [item["id"] for item in results])
        self.client.force_authenticate(self.anne)
        ids = [item["id"] for item in self.client.get("/api/quote-requests/").json()["results"]]
        self.assertEqual(ids, [self.request.pk])

    def test_example_4_a_shipper_with_no_requests_gets_an_empty_list(self):
        self.client.force_authenticate(self.ben)
        self.assertEqual(self.client.get("/api/quote-requests/").json()["results"], [])

    def test_case_7_a_new_request_belongs_to_the_signed_in_shipper(self):
        self.client.force_authenticate(self.ben)
        response = self.client.post("/api/quote-requests/", request_payload(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(QuoteRequest.objects.get(pk=response.json()["id"]).owner, self.ben)

    def test_case_7_the_owner_cannot_be_set_from_the_body(self):
        self.client.force_authenticate(self.ben)
        payload = request_payload(owner=self.anne.pk)
        response = self.client.post("/api/quote-requests/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(QuoteRequest.objects.get(pk=response.json()["id"]).owner, self.ben)
        self.assertNotIn("owner", response.json())

    def test_events_recorded_by_staff_show_to_the_owner_only(self):
        record_event(self.booking, BookingStatus.PICKED_UP, AT_0930, source="admin")
        self.client.force_authenticate(self.anne)
        events = self.client.get(f"/api/bookings/{self.booking.pk}/events/").json()["events"]
        self.assertEqual(len(events), 1)
        self.client.force_authenticate(self.ben)
        self.assertEqual(
            self.client.get(f"/api/bookings/{self.booking.pk}/events/").status_code, 404
        )

    def test_the_quote_expiry_and_booked_flags_still_work_for_the_owner(self):
        self.client.force_authenticate(self.anne)
        body = self.client.get(f"/api/quotes/{self.spare_quote.pk}/").json()
        self.assertIs(body["bookable"], False)  # the other quote of this request is booked


class StaffToolsTests(SignedInAPITestCase):
    def test_case_13_the_advance_booking_command_does_not_need_the_api_sign_in(self):
        request = make_request(owner=make_user("anne@example.com"))
        quote = create_quotes(request, NOW)[1]
        booking = book_quote(quote, contact(DANA), contact(MARCUS), "", AT_0930)
        call_command(
            "advance_booking", booking.booking_number, "picked_up", "--location", "Dallas, TX"
        )
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.PICKED_UP)

    def test_case_13_the_admin_screen_still_has_its_own_sign_in(self):
        users = get_user_model().objects
        users.create_superuser("admin", "admin@example.com", "admin-password-1")
        self.client.force_authenticate(None)
        self.client.logout()
        self.assertEqual(self.client.get("/admin/", follow=False).status_code, 302)
        self.client.login(username="admin", password="admin-password-1")
        self.assertEqual(self.client.get("/admin/").status_code, 200)
