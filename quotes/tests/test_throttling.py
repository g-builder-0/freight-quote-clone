"""Tests for the rate limits on quoting (Slice 16).

The numbered cases are in docs/slices/slice_16_quote_throttling.md. The tests use small rates so
a case needs only a few requests, a fake clock so a minute can pass at once, and an empty cache
before every test. The real rates are checked in their own test and, because every other test in
the project also runs with them, case 11 is the whole suite passing.
"""

from unittest import mock

import yaml
from django.conf import settings
from django.core.cache import cache
from django.test.utils import override_settings
from rest_framework.test import APIClient
from rest_framework.throttling import SimpleRateThrottle

from freight_quote_clone import settings as project_settings
from quotes.models import Quote, QuoteRequest
from quotes.tests.accounts_helpers import SignedInAPITestCase, make_user
from quotes.tests.quote_helpers import NOW, make_request
from quotes.tests.test_api import LIST_URL, TODAY, request_payload
from quotes.tests.test_class_preview import PREVIEW_URL, preview_input
from quotes.tests.test_price_preview import URL as PRICE_URL
from quotes.tests.test_price_preview import body_example_1

WRITE_RATE = "3/min"
PREVIEW_RATE = "4/min"
MESSAGE = "You are sending requests too fast. Try again in {} seconds."


class ThrottleBase(SignedInAPITestCase):
    """Small rates, a clock the test moves by hand, and the dates the quote endpoints expect."""

    def setUp(self):
        cache.clear()
        self.clock = 1_000_000.0
        patches = [
            mock.patch("quotes.serializers.get_today", return_value=TODAY),
            mock.patch("quotes.serializers.get_now", return_value=NOW),
            mock.patch.object(SimpleRateThrottle, "timer", mock.Mock(side_effect=self.read_clock)),
        ]
        for patch in patches:
            patch.start()
            self.addCleanup(patch.stop)
        self.set_rates(WRITE_RATE, PREVIEW_RATE)

    def read_clock(self):
        return self.clock

    def set_rates(self, writes, previews):
        # Merged into the shipped rates, so the sign-in limits (Slice 17) stay defined.
        current = project_settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        rates = {
            **settings.REST_FRAMEWORK,
            "DEFAULT_THROTTLE_RATES": {**current, "quotes-write": writes, "previews": previews},
        }
        override = override_settings(REST_FRAMEWORK=rates)
        override.enable()
        self.addCleanup(override.disable)

    def create(self, client=None, payload=None):
        return (client or self.client).post(
            LIST_URL, request_payload() if payload is None else payload, format="json"
        )

    def get_quotes(self, request=None, client=None):
        request = request or make_request()
        return (client or self.client).post(f"/api/quote-requests/{request.pk}/quotes/")

    def class_preview(self, client=None, **extra):
        return (client or self.client).post(
            PREVIEW_URL, preview_input(500, 48, 40, 48), format="json", **extra
        )

    def price_preview(self, client=None, **extra):
        return (client or self.client).post(PRICE_URL, body_example_1(), format="json", **extra)

    def use_up_writes(self):
        for _ in range(3):
            self.assertEqual(self.create().status_code, 201)

    def use_up_previews(self):
        for _ in range(4):
            self.assertEqual(self.class_preview().status_code, 200)


class WriteLimitTests(ThrottleBase):
    # Case 1
    def test_the_fourth_quote_request_in_a_minute_is_429(self):
        self.use_up_writes()
        self.assertEqual(self.create().status_code, 429)

    def test_the_fourth_quotes_call_in_a_minute_is_429(self):
        request = make_request()
        for _ in range(3):
            self.assertEqual(self.get_quotes(request).status_code, 201)
        self.assertEqual(self.get_quotes(request).status_code, 429)

    def test_the_two_writing_endpoints_share_one_count_creating_first(self):
        request = make_request()
        self.assertEqual(self.create().status_code, 201)
        self.assertEqual(self.create().status_code, 201)
        self.assertEqual(self.get_quotes(request).status_code, 201)
        self.assertEqual(self.create().status_code, 429)
        self.assertEqual(self.get_quotes(request).status_code, 429)

    def test_the_two_writing_endpoints_share_one_count_quoting_first(self):
        request = make_request()
        self.assertEqual(self.get_quotes(request).status_code, 201)
        self.assertEqual(self.get_quotes(request).status_code, 201)
        self.assertEqual(self.create().status_code, 201)
        self.assertEqual(self.get_quotes(request).status_code, 429)
        self.assertEqual(self.create().status_code, 429)

    # Case 4
    def test_a_limited_quote_request_saves_nothing(self):
        self.use_up_writes()
        before = QuoteRequest.objects.count()
        self.assertEqual(self.create().status_code, 429)
        self.assertEqual(QuoteRequest.objects.count(), before)

    def test_a_limited_quotes_call_saves_no_quotes(self):
        request = make_request()
        for _ in range(3):
            self.get_quotes(request)
        before = Quote.objects.count()
        self.assertEqual(before, 9)
        self.assertEqual(self.get_quotes(request).status_code, 429)
        self.assertEqual(Quote.objects.count(), before)

    # Case 5
    def test_one_account_being_limited_does_not_limit_another(self):
        self.use_up_writes()
        self.assertEqual(self.create().status_code, 429)
        ben = APIClient()
        ben.force_authenticate(make_user("ben@example.com"))
        self.assertEqual(self.create(client=ben).status_code, 201)

    # Case 9
    def test_requests_work_again_when_the_minute_has_passed(self):
        self.use_up_writes()
        self.assertEqual(self.create().status_code, 429)
        self.clock += 61
        self.assertEqual(self.create().status_code, 201)

    def test_requests_are_still_limited_just_before_the_minute_ends(self):
        self.use_up_writes()
        self.clock += 59
        self.assertEqual(self.create().status_code, 429)


class PreviewLimitTests(ThrottleBase):
    # Case 2
    def test_the_fifth_class_preview_in_a_minute_is_429(self):
        self.use_up_previews()
        self.assertEqual(self.class_preview().status_code, 429)

    def test_the_class_preview_and_the_price_preview_share_one_count(self):
        self.assertEqual(self.class_preview().status_code, 200)
        self.assertEqual(self.class_preview().status_code, 200)
        self.assertNotEqual(self.price_preview().status_code, 429)
        self.assertNotEqual(self.price_preview().status_code, 429)
        self.assertEqual(self.class_preview().status_code, 429)
        self.assertEqual(self.price_preview().status_code, 429)

    def test_the_price_preview_alone_is_limited_too(self):
        for _ in range(4):
            self.assertNotEqual(self.price_preview().status_code, 429)
        self.assertEqual(self.price_preview().status_code, 429)

    def test_the_previews_do_not_use_up_the_writes(self):
        self.use_up_previews()
        self.assertEqual(self.class_preview().status_code, 429)
        self.assertEqual(self.create().status_code, 201)

    def test_the_writes_do_not_use_up_the_previews(self):
        self.use_up_writes()
        self.assertEqual(self.create().status_code, 429)
        self.assertEqual(self.class_preview().status_code, 200)

    # Case 6
    def test_signed_out_callers_are_counted_by_address(self):
        visitor = APIClient()
        for _ in range(4):
            self.assertEqual(self.class_preview(visitor, REMOTE_ADDR="10.0.0.1").status_code, 200)
        self.assertEqual(self.class_preview(visitor, REMOTE_ADDR="10.0.0.1").status_code, 429)
        self.assertEqual(self.class_preview(visitor, REMOTE_ADDR="10.0.0.2").status_code, 200)

    def test_signed_in_callers_are_counted_by_account_not_address(self):
        anne = APIClient()
        anne.force_authenticate(self.user)
        ben = APIClient()
        ben.force_authenticate(make_user("ben@example.com"))
        for _ in range(4):
            self.assertEqual(self.class_preview(anne, REMOTE_ADDR="10.0.0.1").status_code, 200)
        self.assertEqual(self.class_preview(anne, REMOTE_ADDR="10.0.0.1").status_code, 429)
        self.assertEqual(self.class_preview(ben, REMOTE_ADDR="10.0.0.1").status_code, 200)

    def test_an_account_is_not_confused_with_an_address_that_looks_like_its_number(self):
        visitor = APIClient()
        self.use_up_previews()  # the default shipper, whose id is a small number
        self.assertEqual(self.class_preview(visitor, REMOTE_ADDR="1").status_code, 200)


class AnswerTests(ThrottleBase):
    # Case 3
    def test_the_429_names_the_seconds_to_wait_in_the_header_and_the_message(self):
        self.use_up_writes()
        response = self.create()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "60")
        self.assertEqual(response.json(), {"detail": MESSAGE.format(60)})

    def test_the_seconds_shrink_as_the_minute_passes(self):
        self.use_up_writes()
        self.clock += 25
        response = self.create()
        self.assertEqual(response["Retry-After"], "35")
        self.assertEqual(response.json(), {"detail": MESSAGE.format(35)})

    def test_a_part_of_a_second_is_rounded_up_to_one_and_says_second(self):
        self.use_up_writes()
        self.clock += 59.5
        response = self.create()
        self.assertEqual(response["Retry-After"], "1")
        self.assertEqual(
            response.json(), {"detail": "You are sending requests too fast. Try again in 1 second."}
        )

    def test_the_seconds_are_rounded_up_not_down(self):
        self.use_up_writes()
        self.clock += 10.2  # 49.8 seconds are left
        response = self.create()
        self.assertEqual(response["Retry-After"], "50")
        self.assertEqual(response.json(), {"detail": MESSAGE.format(50)})

    def test_a_lowered_rate_still_gives_a_wait(self):
        self.use_up_writes()
        self.set_rates("1/min", PREVIEW_RATE)  # three requests are counted, one is allowed
        response = self.create()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "60")
        self.assertEqual(response.json(), {"detail": MESSAGE.format(60)})

    def test_the_header_is_a_whole_number_of_at_least_one(self):
        self.use_up_writes()
        for moved in (0, 10.2, 59.9):
            self.clock = 1_000_000.0 + moved
            value = self.create()["Retry-After"]
            self.assertTrue(value.isdigit() and int(value) >= 1, value)

    def test_the_preview_429_has_the_same_shape(self):
        self.use_up_previews()
        response = self.class_preview()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "60")
        self.assertEqual(response.json(), {"detail": MESSAGE.format(60)})

    def test_other_errors_are_unchanged(self):
        response = self.client.post(LIST_URL, {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertNotIn("Retry-After", response)
        self.assertEqual(self.client.get("/api/quote-requests/999/").status_code, 404)


class OrderOfChecksTests(ThrottleBase):
    # Case 8
    def test_signed_out_on_a_writing_endpoint_is_401_never_429(self):
        self.use_up_writes()
        visitor = APIClient()
        for _ in range(6):
            self.assertEqual(self.create(client=visitor).status_code, 401)
            self.assertEqual(self.get_quotes(client=visitor).status_code, 401)

    def test_a_bad_body_counts_toward_the_limit_and_is_400_until_then(self):
        for _ in range(3):
            self.assertEqual(self.client.post(LIST_URL, {}, format="json").status_code, 400)
        self.assertEqual(self.client.post(LIST_URL, {}, format="json").status_code, 429)
        self.assertEqual(self.create().status_code, 429)

    def test_an_unknown_request_counts_too_and_is_404_until_then(self):
        for _ in range(3):
            self.assertEqual(self.client.post("/api/quote-requests/999/quotes/").status_code, 404)
        self.assertEqual(self.client.post("/api/quote-requests/999/quotes/").status_code, 429)

    def test_another_accounts_request_counts_and_is_still_404(self):
        theirs = make_request(owner=make_user("ben@example.com"))
        for _ in range(3):
            self.assertEqual(self.get_quotes(theirs).status_code, 404)
        self.assertEqual(self.get_quotes(theirs).status_code, 429)


class UnlimitedEndpointsTests(ThrottleBase):
    # Case 7
    def test_nothing_else_is_ever_429(self):
        self.set_rates("1/min", "1/min")
        request = make_request()
        reads = [
            ("get", "/api/limits/"),
            ("get", "/api/auth/me/"),
            ("get", LIST_URL),
            ("get", f"/api/quote-requests/{request.pk}/"),
            ("get", f"/api/quote-requests/{request.pk}/quotes/"),
            ("get", "/api/bookings/"),
            ("get", "/api/bookings/999/"),
            ("get", "/api/quotes/999/"),
            ("post", "/api/quotes/999/bookings/"),
            ("post", "/api/bookings/999/cancel/"),
            ("post", "/api/auth/logout/"),
            ("post", "/api/carrier-updates/"),
        ]
        for method, url in reads:
            for _ in range(5):
                response = getattr(self.client, method)(url)
                self.assertNotEqual(response.status_code, 429, f"{method} {url}")


class RatesFromSettingsTests(ThrottleBase):
    # Case 10
    def test_changing_the_setting_changes_the_limit(self):
        self.set_rates("1/min", PREVIEW_RATE)
        self.assertEqual(self.create().status_code, 201)
        self.assertEqual(self.create().status_code, 429)

    def test_a_larger_rate_allows_more(self):
        self.set_rates("5/min", PREVIEW_RATE)
        for _ in range(5):
            self.assertEqual(self.create().status_code, 201)
        self.assertEqual(self.create().status_code, 429)

    def test_the_rates_the_project_ships_with(self):
        rates = project_settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        self.assertEqual(rates["quotes-write"], "20/min")
        self.assertEqual(rates["previews"], "120/min")

    def test_the_throttles_are_not_switched_off_for_tests(self):
        names = {c.__name__ for c in _throttle_classes()}
        self.assertEqual(names, {"QuotesWriteThrottle", "PreviewThrottle"})


def _throttle_classes():
    from quotes.views import ClassPreviewView, PricePreviewView, QuoteRequestViewSet

    found = set()
    for view in (ClassPreviewView, PricePreviewView, QuoteRequestViewSet):
        found.update(view.throttle_classes)
    return found


class SchemaTests(ThrottleBase):
    # Case 12
    def schema(self):
        response = self.client.get("/api/schema/")
        self.assertEqual(response.status_code, 200)
        return yaml.safe_load(response.content)

    def test_the_four_limited_operations_list_a_429_with_a_retry_after_header(self):
        paths = self.schema()["paths"]
        limited = [
            ("post", "/api/quote-requests/"),
            ("post", "/api/quote-requests/{id}/quotes/"),
            ("post", "/api/class-preview/"),
            ("post", "/api/price-preview/"),
        ]
        for method, path in limited:
            response = paths[path][method]["responses"]["429"]
            self.assertEqual(response["headers"]["Retry-After"]["schema"], {"type": "integer"})
            self.assertIn("application/json", response["content"])

    def test_no_other_operation_lists_a_429(self):
        limited = {
            "/api/quote-requests/": "post",
            "/api/quote-requests/{id}/quotes/": "post",
            "/api/class-preview/": "post",
            "/api/price-preview/": "post",
            # Slice 17: sign-in and registration are limited too.
            "/api/auth/login/": "post",
            "/api/auth/register/": "post",
        }
        for path, item in self.schema()["paths"].items():
            for method, operation in item.items():
                if not isinstance(operation, dict) or "responses" not in operation:
                    continue
                listed = "429" in operation["responses"]
                self.assertEqual(listed, limited.get(path) == method, f"{method} {path}")
