"""Slice 3 step 4 and Slice 4: the table of allowed booking status changes."""

from django.test import SimpleTestCase

from quotes.booking_status import ALLOWED_TRANSITIONS, can_transition
from quotes.models import BookingStatus

# Graham's table (Slice 3 notes, decided 2026-11-24): the only changes allowed.
ALLOWED = {
    (BookingStatus.BOOKED, BookingStatus.PICKED_UP),
    (BookingStatus.BOOKED, BookingStatus.CANCELLED),
    (BookingStatus.PICKED_UP, BookingStatus.IN_TRANSIT),
    (BookingStatus.IN_TRANSIT, BookingStatus.DELIVERED),
}


class CanTransitionTests(SimpleTestCase):
    def test_the_four_allowed_changes(self):
        for current, new in ALLOWED:
            with self.subTest(current=current, new=new):
                self.assertTrue(can_transition(current, new))

    def test_case_5_every_other_pair_is_refused(self):
        for current in BookingStatus.values:
            for new in BookingStatus.values:
                with self.subTest(current=current, new=new):
                    self.assertEqual(can_transition(current, new), (current, new) in ALLOWED)

    def test_delivered_and_cancelled_are_final(self):
        self.assertEqual(ALLOWED_TRANSITIONS[BookingStatus.DELIVERED], frozenset())
        self.assertEqual(ALLOWED_TRANSITIONS[BookingStatus.CANCELLED], frozenset())

    def test_case_5_every_status_has_a_row_in_the_table(self):
        self.assertEqual(set(ALLOWED_TRANSITIONS), set(BookingStatus.values))
        self.assertEqual(
            set(BookingStatus.values),
            {"booked", "picked_up", "in_transit", "delivered", "cancelled"},
        )

    def test_an_unknown_status_cannot_change(self):
        self.assertFalse(can_transition("shipped", BookingStatus.CANCELLED))
