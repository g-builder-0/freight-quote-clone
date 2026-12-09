"""Slice 20: GET /api/pickup-dates/ gives the next two valid pickup dates.

Expected dates come from the 2026 calendar (Tue Dec 1, Fri Dec 4, Sat Dec 5, Sun Dec 6, Mon Dec 7);
see docs/slices/slice_20_everyday_ui_touches.md, cases 1 to 7. "Today" is replaced the same way
the quote tests replace it (`quotes.serializers.get_today`).
"""

from datetime import date, timedelta
from unittest import mock

from rest_framework.test import APITestCase

from quotes import pickup
from quotes.models import Booking, HandlingUnit, QuoteRequest

URL = "/api/pickup-dates/"
GET_TODAY = "quotes.serializers.get_today"


def dates_for(test, today: date):
    with mock.patch(GET_TODAY, return_value=today):
        response = test.client.get(URL)
    test.assertEqual(response.status_code, 200)
    return response.json()


class PickupDatesTests(APITestCase):
    def test_1_on_a_tuesday_the_next_two_days_are_wednesday_and_thursday(self):
        self.assertEqual(
            dates_for(self, date(2026, 12, 1)), {"dates": ["2026-12-02", "2026-12-03"]}
        )

    def test_2_from_friday_saturday_or_sunday_the_dates_are_monday_and_tuesday(self):
        for today in (date(2026, 12, 4), date(2026, 12, 5), date(2026, 12, 6)):
            with self.subTest(today=today):
                self.assertEqual(dates_for(self, today), {"dates": ["2026-12-07", "2026-12-08"]})

    def test_3_every_date_given_passes_the_pickup_rule(self):
        for offset in range(14):
            today = date(2026, 12, 1) + timedelta(days=offset)
            with self.subTest(today=today):
                given = [date.fromisoformat(d) for d in dates_for(self, today)["dates"]]
                self.assertEqual(len(given), 2)
                self.assertLess(given[0], given[1])
                for day in given:
                    pickup.validate_pickup_date(day, today)  # raises if the rule is broken

    def test_4_no_sign_in_is_needed_and_only_get_is_allowed(self):
        self.assertEqual(self.client.get(URL).status_code, 200)
        for method in (self.client.post, self.client.put, self.client.patch, self.client.delete):
            with self.subTest(method=method.__name__):
                self.assertEqual(method(URL).status_code, 405)

    def test_5_the_endpoint_stores_nothing(self):
        def counts():
            return (
                QuoteRequest.objects.count(),
                HandlingUnit.objects.count(),
                Booking.objects.count(),
            )

        before = counts()
        self.client.get(URL)
        self.assertEqual(counts(), before)

    def test_6_today_is_read_from_the_same_function_the_quote_rules_use(self):
        with mock.patch(GET_TODAY, return_value=date(2026, 12, 1)) as fake:
            self.client.get(URL)
        fake.assert_called()
