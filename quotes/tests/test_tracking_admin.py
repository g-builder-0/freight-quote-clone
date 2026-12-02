"""Slice 4 case 10: recording events in the Django admin."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from quotes.models import Booking, TrackingEvent
from quotes.tests.test_tracking_events import PICKED_UP_AT, booked, record_event


class TrackingAdminTests(TestCase):
    def setUp(self):
        self.booking = booked()
        self.staff = get_user_model().objects.create_superuser("ops", "ops@example.com", "pw")
        self.add_url = reverse("admin:quotes_trackingevent_add")

    def post(self, status="picked_up", **extra):
        body = {"booking": self.booking.pk, "status": status, "location": "Dallas", "note": ""}
        return self.client.post(self.add_url, {**body, **extra})

    def test_staff_add_an_event_and_the_status_changes(self):
        self.client.force_login(self.staff)
        response = self.post()
        self.assertEqual(response.status_code, 302)
        event = TrackingEvent.objects.get()
        self.assertEqual(
            (event.status, event.source, event.recorded_by), ("picked_up", "admin", self.staff)
        )
        self.assertEqual(event.location, "Dallas")
        self.assertEqual(Booking.objects.get().status, "picked_up")

    def test_a_refused_change_shows_the_reason_and_saves_nothing(self):
        self.client.force_login(self.staff)
        response = self.post(status="delivered")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "A booking that is booked cannot change to delivered.")
        self.assertEqual(TrackingEvent.objects.count(), 0)
        self.assertEqual(Booking.objects.get().status, "booked")

    def test_booked_and_cancelled_are_not_offered_as_statuses(self):
        self.client.force_login(self.staff)
        response = self.post(status="cancelled")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(TrackingEvent.objects.count(), 0)

    def test_a_visitor_who_is_not_signed_in_is_sent_to_sign_in(self):
        response = self.post()
        self.assertEqual(response.status_code, 302)
        self.assertIn("/login/", response["Location"])
        self.assertEqual(TrackingEvent.objects.count(), 0)

    def test_events_cannot_be_changed_or_deleted_and_bookings_stay_read_only(self):
        event = record_event(self.booking, "picked_up", PICKED_UP_AT, source="test")
        self.client.force_login(self.staff)
        change = reverse("admin:quotes_trackingevent_change", args=[event.pk])
        self.assertEqual(self.client.post(change, {"note": "x"}).status_code, 403)
        delete = reverse("admin:quotes_trackingevent_delete", args=[event.pk])
        self.assertEqual(self.client.post(delete, {"post": "yes"}).status_code, 403)
        self.assertEqual(self.client.get(reverse("admin:quotes_booking_add")).status_code, 403)
        self.assertEqual(TrackingEvent.objects.get().note, "")
