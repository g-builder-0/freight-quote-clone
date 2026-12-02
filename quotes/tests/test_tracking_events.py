"""Slice 4: record_event, the TrackingEvent row, and cancelling once a booking has moved on.

Examples 1 to 3 are Graham's (approved 2026-12-01); cases 6 to 8 are the agent's.
"""

from datetime import UTC, datetime

from django.contrib.auth import get_user_model
from django.test import TestCase

from quotes.booking_service import BookingConflict, cancel_booking, record_event
from quotes.models import Booking, BookingStatus, ImmutableRecordError, TrackingEvent
from quotes.tests.test_booking_service import book_case_1, case_1_request, mid_quote

PICKED_UP_AT = datetime(2026, 11, 30, 14, 0, tzinfo=UTC)  # 08:00 in Chicago
IN_TRANSIT_AT = datetime(2026, 11, 30, 21, 30, tzinfo=UTC)
DELIVERED_AT = datetime(2026, 12, 2, 17, 15, tzinfo=UTC)


def booked():
    return book_case_1(mid_quote(case_1_request()))


def advance(booking, *statuses):
    """Record the given statuses in order, at the three fixed times."""
    times = [PICKED_UP_AT, IN_TRANSIT_AT, DELIVERED_AT]
    for status, now in zip(statuses, times, strict=False):
        record_event(booking, status, now, source="test")


class Example1Tests(TestCase):
    def test_example_1_a_booking_moves_through_the_three_steps(self):
        booking = booked()
        seen = []
        for status, now in [
            (BookingStatus.PICKED_UP, PICKED_UP_AT),
            (BookingStatus.IN_TRANSIT, IN_TRANSIT_AT),
            (BookingStatus.DELIVERED, DELIVERED_AT),
        ]:
            event = record_event(booking, status, now, source="test")
            self.assertEqual(event.status, status)
            seen.append(Booking.objects.get(pk=booking.pk).status)
        self.assertEqual(seen, ["picked_up", "in_transit", "delivered"])
        history = list(booking.events.order_by("id").values_list("status", flat=True))
        self.assertEqual(history, ["picked_up", "in_transit", "delivered"])

    def test_the_returned_booking_row_is_updated_too(self):
        booking = booked()
        record_event(booking, BookingStatus.PICKED_UP, PICKED_UP_AT, source="test")
        self.assertEqual(Booking.objects.get(pk=booking.pk).status, "picked_up")


class Example2Tests(TestCase):
    def assert_refused(self, booking, new_status, reason):
        history_before = list(TrackingEvent.objects.values_list("id", flat=True))
        status_before = Booking.objects.get(pk=booking.pk).status
        with self.assertRaises(BookingConflict) as raised:
            record_event(booking, new_status, DELIVERED_AT, source="test")
        self.assertEqual(str(raised.exception), reason)
        self.assertEqual(Booking.objects.get(pk=booking.pk).status, status_before)
        self.assertEqual(list(TrackingEvent.objects.values_list("id", flat=True)), history_before)

    def test_example_2_booked_to_delivered(self):
        self.assert_refused(
            booked(),
            BookingStatus.DELIVERED,
            "A booking that is booked cannot change to delivered.",
        )

    def test_example_2_booked_to_in_transit(self):
        self.assert_refused(
            booked(),
            BookingStatus.IN_TRANSIT,
            "A booking that is booked cannot change to in transit.",
        )

    def test_example_2_delivered_to_in_transit(self):
        booking = booked()
        advance(booking, "picked_up", "in_transit", "delivered")
        self.assert_refused(
            booking,
            BookingStatus.IN_TRANSIT,
            "A booking that is delivered cannot change to in transit.",
        )

    def test_example_2_cancelled_to_picked_up(self):
        booking = booked()
        cancel_booking(booking, "Shipper cancelled", PICKED_UP_AT)
        self.assert_refused(
            booking,
            BookingStatus.PICKED_UP,
            "A booking that is cancelled cannot change to picked up.",
        )


class Example3Tests(TestCase):
    def test_example_3_a_picked_up_booking_cannot_be_cancelled(self):
        booking = booked()
        advance(booking, "picked_up")
        with self.assertRaises(BookingConflict) as raised:
            cancel_booking(booking, "Changed my mind", IN_TRANSIT_AT)
        self.assertEqual(str(raised.exception), "A booking that is picked up cannot be cancelled.")
        stored = Booking.objects.get(pk=booking.pk)
        self.assertEqual(stored.status, BookingStatus.PICKED_UP)
        self.assertIsNone(stored.cancelled_at)
        self.assertEqual(stored.cancel_reason, "")

    def test_a_cancelled_booking_still_says_it_is_already_cancelled(self):
        booking = booked()
        cancel_booking(booking, "Shipper cancelled", PICKED_UP_AT)
        with self.assertRaises(BookingConflict) as raised:
            cancel_booking(booking, "Again", IN_TRANSIT_AT)
        self.assertEqual(str(raised.exception), "This booking is already cancelled.")

    def test_an_in_transit_booking_cannot_be_cancelled(self):
        booking = booked()
        advance(booking, "picked_up", "in_transit")
        with self.assertRaises(BookingConflict) as raised:
            cancel_booking(booking, "Too late", DELIVERED_AT)
        self.assertEqual(str(raised.exception), "A booking that is in transit cannot be cancelled.")

    def test_a_delivered_booking_cannot_be_cancelled(self):
        booking = booked()
        advance(booking, "picked_up", "in_transit", "delivered")
        with self.assertRaises(BookingConflict) as raised:
            cancel_booking(booking, "Too late", DELIVERED_AT)
        self.assertEqual(str(raised.exception), "A booking that is delivered cannot be cancelled.")


class RecordEventTests(TestCase):
    """Cases 6 and 7: what an event stores, and the two statuses that are not events."""

    def test_case_6_an_event_stores_everything_it_is_given(self):
        user = get_user_model().objects.create_user("ops", password="x", is_staff=True)
        booking = booked()
        event = record_event(
            booking,
            BookingStatus.PICKED_UP,
            PICKED_UP_AT,
            occurred_at=datetime(2026, 11, 30, 13, 45, tzinfo=UTC),
            location="Dallas, TX terminal",
            note="Driver signed R. Alvarez",
            source="admin",
            recorded_by=user,
        )
        stored = TrackingEvent.objects.get(pk=event.pk)
        self.assertEqual(stored.booking_id, booking.pk)
        self.assertEqual(stored.status, "picked_up")
        self.assertEqual(stored.occurred_at, datetime(2026, 11, 30, 13, 45, tzinfo=UTC))
        self.assertEqual(stored.recorded_at, PICKED_UP_AT)
        self.assertEqual(stored.location, "Dallas, TX terminal")
        self.assertEqual(stored.note, "Driver signed R. Alvarez")
        self.assertEqual(stored.source, "admin")
        self.assertEqual(stored.recorded_by, user)

    def test_case_6_without_occurred_at_the_event_time_is_the_clock_passed_in(self):
        event = record_event(booked(), BookingStatus.PICKED_UP, PICKED_UP_AT, source="command")
        self.assertEqual(event.occurred_at, PICKED_UP_AT)
        self.assertEqual(event.recorded_at, PICKED_UP_AT)
        self.assertEqual(event.location, "")
        self.assertEqual(event.note, "")
        self.assertIsNone(event.recorded_by)

    def test_case_6_the_text_limits_are_100_and_200_characters(self):
        booking = booked()
        with self.assertRaises(ValueError):
            record_event(booking, "picked_up", PICKED_UP_AT, source="t", location="x" * 101)
        with self.assertRaises(ValueError):
            record_event(booking, "picked_up", PICKED_UP_AT, source="t", note="x" * 201)
        self.assertEqual(TrackingEvent.objects.count(), 0)
        event = record_event(
            booking, "picked_up", PICKED_UP_AT, source="t", location="x" * 100, note="y" * 200
        )
        self.assertEqual((len(event.location), len(event.note)), (100, 200))

    def test_case_7_booked_and_cancelled_are_not_tracking_events(self):
        booking = booked()
        for status in (BookingStatus.BOOKED, BookingStatus.CANCELLED, "shipped"):
            with self.subTest(status=status), self.assertRaises(ValueError):
                record_event(booking, status, PICKED_UP_AT, source="test")
        self.assertEqual(TrackingEvent.objects.count(), 0)
        self.assertEqual(Booking.objects.get(pk=booking.pk).status, BookingStatus.BOOKED)

    def test_a_failure_after_the_status_change_saves_neither(self):
        booking = booked()
        from unittest import mock

        with mock.patch.object(TrackingEvent.objects, "create", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                record_event(booking, BookingStatus.PICKED_UP, PICKED_UP_AT, source="test")
        self.assertEqual(Booking.objects.get(pk=booking.pk).status, BookingStatus.BOOKED)


class TrackingEventRowTests(TestCase):
    """Case 8: an event is history, like a quote."""

    def setUp(self):
        self.booking = booked()
        self.event = record_event(
            self.booking, BookingStatus.PICKED_UP, PICKED_UP_AT, note="Original", source="test"
        )

    def test_case_8_a_saved_event_cannot_be_changed(self):
        self.event.note = "Changed"
        with self.assertRaises(ImmutableRecordError):
            self.event.save()
        self.event.refresh_from_db()
        self.assertEqual(self.event.note, "Original")

    def test_case_8_a_saved_event_cannot_be_deleted(self):
        with self.assertRaises(ImmutableRecordError):
            self.event.delete()
        self.assertEqual(TrackingEvent.objects.count(), 1)

    def test_events_reach_their_booking(self):
        self.assertEqual(list(self.booking.events.all()), [self.event])

    def test_the_status_of_an_event_is_one_of_the_three_tracking_statuses(self):
        field = TrackingEvent._meta.get_field("status")
        self.assertEqual(
            [value for value, _ in field.choices], ["picked_up", "in_transit", "delivered"]
        )
