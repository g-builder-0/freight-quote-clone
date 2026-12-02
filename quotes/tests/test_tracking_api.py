"""Slice 4 example 4 and cases 11 to 13: the read-only events API."""

from quotes.booking_service import cancel_booking, record_event
from quotes.models import Booking, Quote
from quotes.services import create_quotes
from quotes.tests.quote_helpers import NOW
from quotes.tests.test_booking_api import AT_0930, BookingApiBase
from quotes.tests.test_booking_service import case_1_request
from quotes.tests.test_tracking_events import DELIVERED_AT, IN_TRANSIT_AT, PICKED_UP_AT, advance


class TrackingApiTests(BookingApiBase):
    def make_booking(self):
        quote = create_quotes(case_1_request(), NOW)[1]
        body = self.book(quote).json()
        return body["id"], Booking.objects.get(pk=body["id"])

    def test_example_4_a_booking_with_no_events_returns_an_empty_list(self):
        booking_id, _ = self.make_booking()
        self.assertEqual(
            self.client.get(f"/api/bookings/{booking_id}/events/").json(), {"events": []}
        )
        self.assertEqual(self.client.get(f"/api/bookings/{booking_id}/").json()["events"], [])

    def test_example_4_an_unknown_booking_is_404(self):
        self.assertEqual(self.client.get("/api/bookings/999/events/").status_code, 404)

    def test_case_11_events_are_listed_oldest_first_with_four_fields(self):
        booking_id, booking = self.make_booking()
        record_event(
            booking,
            "picked_up",
            PICKED_UP_AT,
            source="admin",
            location="Dallas, TX",
            note="Signed R. Alvarez",
        )
        record_event(booking, "in_transit", IN_TRANSIT_AT, source="command")
        listed = self.client.get(f"/api/bookings/{booking_id}/events/").json()["events"]
        self.assertEqual([e["status"] for e in listed], ["picked_up", "in_transit"])
        self.assertEqual(set(listed[0]), {"status", "occurred_at", "location", "note"})
        self.assertEqual(listed[0]["location"], "Dallas, TX")
        self.assertEqual(listed[0]["note"], "Signed R. Alvarez")
        self.assertTrue(listed[0]["occurred_at"].startswith("2026-11-30T08:00:00"))
        self.assertEqual(listed[1]["location"], "")
        detail = self.client.get(f"/api/bookings/{booking_id}/").json()
        self.assertEqual(detail["events"], listed)
        self.assertEqual(detail["status"], "in_transit")
        self.assertNotIn(
            "source", self.client.get(f"/api/bookings/{booking_id}/events/").content.decode()
        )

    def test_a_cancelled_booking_shows_no_events(self):
        booking_id, booking = self.make_booking()
        cancel_booking(booking, "Shipper cancelled", AT_0930)
        self.assertEqual(
            self.client.get(f"/api/bookings/{booking_id}/events/").json(), {"events": []}
        )

    def test_case_11_the_events_url_accepts_only_get(self):
        booking_id, _ = self.make_booking()
        url = f"/api/bookings/{booking_id}/events/"
        for method in ("post", "put", "patch", "delete"):
            with self.subTest(method=method):
                response = getattr(self.client, method)(url, {"status": "delivered"}, format="json")
                self.assertEqual(response.status_code, 405)
        self.assertEqual(self.client.get(f"/api/bookings/{booking_id}/").json()["status"], "booked")

    def test_case_12_labels_and_bill_of_lading_work_at_every_tracking_status(self):
        booking_id, booking = self.make_booking()
        for status in ("picked_up", "in_transit", "delivered"):
            with self.subTest(status=status):
                record_event(booking, status, DELIVERED_AT, source="test")
                self.assertEqual(
                    self.client.get(f"/api/bookings/{booking_id}/labels/").status_code, 200
                )
                self.assertEqual(
                    self.client.get(f"/api/bookings/{booking_id}/bill-of-lading/").status_code, 200
                )

    def test_case_12_labels_are_still_refused_for_a_cancelled_booking(self):
        booking_id, _ = self.make_booking()
        self.cancel(booking_id)
        self.assertEqual(self.client.get(f"/api/bookings/{booking_id}/labels/").status_code, 409)

    def test_example_3_over_the_api_a_picked_up_booking_cannot_be_cancelled(self):
        booking_id, booking = self.make_booking()
        advance(booking, "picked_up")
        response = self.cancel(booking_id)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            response.json(), {"detail": "A booking that is picked up cannot be cancelled."}
        )
        self.assertEqual(
            self.client.get(f"/api/bookings/{booking_id}/").json()["status"], "picked_up"
        )

    def test_case_13_a_quote_whose_booking_moved_on_is_still_already_booked(self):
        booking_id, booking = self.make_booking()
        advance(booking, "picked_up")
        quote = Quote.objects.get(pk=booking.quote_id)
        response = self.book(quote)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json(), {"detail": "This quote has already been booked."})
