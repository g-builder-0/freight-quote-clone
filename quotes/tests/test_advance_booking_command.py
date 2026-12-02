"""Slice 4 case 9: the advance_booking command."""

from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from quotes.models import Booking, TrackingEvent
from quotes.tests.test_tracking_events import booked


def run(*args):
    out = StringIO()
    call_command("advance_booking", *args, stdout=out)
    return out.getvalue()


class AdvanceBookingCommandTests(TestCase):
    def setUp(self):
        self.booking = booked()
        self.number = self.booking.booking_number

    def test_it_advances_a_booking_and_records_source_command(self):
        output = run(self.number, "picked_up", "--location", "Dallas, TX", "--note", "On time")
        self.assertIn("is now picked up", output)
        event = TrackingEvent.objects.get()
        self.assertEqual(
            (event.source, event.location, event.note, event.recorded_by),
            ("command", "Dallas, TX", "On time", None),
        )
        self.assertEqual(Booking.objects.get().status, "picked_up")

    def test_the_three_spellings_of_a_status(self):
        for spelling in ("picked_up", "picked up", "Picked-Up"):
            with self.subTest(spelling=spelling):
                Booking.objects.update(status="booked")
                TrackingEvent.objects.all()._raw_delete(TrackingEvent.objects.db)
                run(self.number, spelling)
                self.assertEqual(Booking.objects.get().status, "picked_up")

    def test_an_unknown_booking_number_is_refused(self):
        for text in ("BK-999999", "nonsense", "BK-abc"):
            with self.subTest(text=text), self.assertRaises(CommandError) as raised:
                run(text, "picked_up")
            self.assertIn("There is no booking", str(raised.exception))
        self.assertEqual(TrackingEvent.objects.count(), 0)

    def test_an_unknown_status_is_refused(self):
        with self.assertRaises(CommandError) as raised:
            run(self.number, "shipped")
        self.assertIn("picked_up, in_transit, delivered", str(raised.exception))
        self.assertEqual(Booking.objects.get().status, "booked")

    def test_booked_and_cancelled_are_not_accepted_as_statuses(self):
        for status in ("booked", "cancelled"):
            with self.subTest(status=status), self.assertRaises(CommandError):
                run(self.number, status)

    def test_a_refused_change_prints_the_reason_and_saves_nothing(self):
        with self.assertRaises(CommandError) as raised:
            run(self.number, "delivered")
        self.assertEqual(
            str(raised.exception), "A booking that is booked cannot change to delivered."
        )
        self.assertEqual(TrackingEvent.objects.count(), 0)
        self.assertEqual(Booking.objects.get().status, "booked")

    def test_text_that_is_too_long_is_refused(self):
        with self.assertRaises(CommandError):
            run(self.number, "picked_up", "--location", "x" * 101)
        self.assertEqual(TrackingEvent.objects.count(), 0)
