"""Tests for the rate limits on sign-in and registration (Slice 17).

The numbered cases are in docs/slices/slice_17_sign_in_limits.md. The tests use small rates so a
case needs only a few requests, a fake clock so a minute or an hour can pass at once, and an empty
cache before every test. Case 14 (the quoting limits are unchanged) is the Slice 16 tests still
passing; the rest of the suite passing with the real rates is the proof that no other test is
slowed down by these limits.
"""

import hashlib
from unittest import mock

import yaml
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.core.cache import cache
from django.test.utils import override_settings
from rest_framework.test import APIClient, APITestCase
from rest_framework.throttling import SimpleRateThrottle

from freight_quote_clone import settings as project_settings
from quotes.accounts import normalise_email
from quotes.tests.accounts_helpers import GOOD_PASSWORD, make_user
from quotes.tests.test_api import LIST_URL, TODAY, request_payload
from quotes.throttling import (
    LoginEmailMinuteThrottle,
    _email_in,
    attempts_message,
)

LOGIN = "/api/auth/login/"
REGISTER = "/api/auth/register/"
LOGOUT = "/api/auth/logout/"
ME = "/api/auth/me/"
WRONG = "The email or password is not right."
ANNE = "anne@example.com"
WRONG_PASSWORD = "wrong-password-1"

EMAIL_MIN = "login-email-minute"
EMAIL_HOUR = "login-email-hour"
ADDRESS_MIN = "login-address-minute"
ADDRESS_HOUR = "login-address-hour"
REGISTER_HOUR = "register-address-hour"

# Small rates for the tests. The address limits start high so that the email limits can be tried on
# their own, and the other way round.
TEST_RATES = {
    EMAIL_MIN: "3/min",
    EMAIL_HOUR: "6/hour",
    ADDRESS_MIN: "100/min",
    ADDRESS_HOUR: "100/hour",
    REGISTER_HOUR: "3/hour",
}


def attempts(seconds):
    unit = "second" if seconds == 1 else "seconds"
    return f"Too many attempts. Try again in {seconds} {unit}."


class SignInLimitBase(APITestCase):
    """Small rates, a clock the test moves by hand, and Anne's account."""

    def setUp(self):
        cache.clear()
        self.clock = 1_000_000.0
        patch = mock.patch.object(SimpleRateThrottle, "timer", mock.Mock(side_effect=self.now))
        patch.start()
        self.addCleanup(patch.stop)
        make_user(ANNE)
        self.set_rates({})

    def now(self):
        return self.clock

    def set_rates(self, changes):
        current = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        rates = {**current, **TEST_RATES, **changes}
        override = override_settings(
            REST_FRAMEWORK={**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": rates}
        )
        override.enable()
        self.addCleanup(override.disable)

    def login(self, email=ANNE, password=WRONG_PASSWORD, address="10.0.0.1", client=None):
        return (client or self.client).post(
            LOGIN, {"email": email, "password": password}, format="json", REMOTE_ADDR=address
        )

    def register(self, email="new@example.com", address="10.0.0.1"):
        return self.client.post(
            REGISTER,
            {"email": email, "password": GOOD_PASSWORD},
            format="json",
            REMOTE_ADDR=address,
        )


class EmailLimitTests(SignInLimitBase):
    # Case 1
    def test_the_fourth_attempt_in_a_minute_for_one_email_is_429(self):
        for _ in range(3):
            self.assertEqual(self.login().status_code, 400)
        self.assertEqual(self.login().status_code, 429)

    def test_the_attempts_may_come_from_any_addresses(self):
        for number in range(3):
            self.assertEqual(self.login(address=f"10.0.1.{number}").status_code, 400)
        self.assertEqual(self.login(address="10.0.1.99").status_code, 429)

    def test_successful_attempts_count_too(self):
        self.assertEqual(self.login().status_code, 400)
        self.assertEqual(self.login(password=GOOD_PASSWORD).status_code, 200)
        self.assertEqual(self.login().status_code, 400)
        self.assertEqual(self.login(password=GOOD_PASSWORD).status_code, 429)

    def test_another_email_is_not_limited_by_this_ones_count(self):
        make_user("ben@example.com")
        for _ in range(3):
            self.login()
        self.assertEqual(self.login(email="ben@example.com").status_code, 400)

    # Case 2
    def test_case_and_surrounding_spaces_share_one_count(self):
        for email in ("anne@example.com", "ANNE@example.com", "  Anne@Example.com "):
            self.assertEqual(self.login(email=email).status_code, 400)
        self.assertEqual(self.login(email="anne@example.com").status_code, 429)
        self.assertEqual(self.login(email="ANNE@EXAMPLE.COM").status_code, 429)

    def test_the_count_uses_the_same_rule_as_the_account_lookup(self):
        for value in ("anne@example.com", " ANNE@Example.com ", "Ünï@Example.com", "a@b.co\t"):
            request = mock.Mock(data={"email": value})
            throttle = LoginEmailMinuteThrottle()
            key = throttle.get_cache_key(request, None)
            wanted = hashlib.sha256(normalise_email(value).encode()).hexdigest()
            self.assertTrue(key.endswith(wanted), value)

    # Case 3
    def test_the_hour_limit_applies_when_the_minute_limit_is_not_reached(self):
        for _ in range(3):
            self.assertEqual(self.login().status_code, 400)
        self.clock += 61
        for _ in range(3):
            self.assertEqual(self.login().status_code, 400)
        self.clock += 61
        response = self.login()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], str(3600 - 122))
        self.assertEqual(response.json(), {"detail": "Too many attempts. Try again in 58 minutes."})

    def test_after_the_hour_passes_the_email_may_try_again(self):
        for _ in range(3):
            self.login()
        self.clock += 61
        for _ in range(3):
            self.login()
        self.clock += 3600
        self.assertEqual(self.login().status_code, 400)


class AddressLimitTests(SignInLimitBase):
    # Case 4
    def test_the_fifth_attempt_in_a_minute_from_one_address_is_429(self):
        self.set_rates({ADDRESS_MIN: "4/min", EMAIL_MIN: "100/min", EMAIL_HOUR: "100/hour"})
        for number in range(4):
            self.assertEqual(self.login(email=f"user{number}@example.com").status_code, 400)
        self.assertEqual(self.login(email="user9@example.com").status_code, 429)

    def test_a_second_address_is_not_affected(self):
        self.set_rates({ADDRESS_MIN: "4/min", EMAIL_MIN: "100/min", EMAIL_HOUR: "100/hour"})
        for number in range(5):
            self.login(email=f"user{number}@example.com", address="10.0.0.1")
        self.assertEqual(self.login(email=ANNE, address="10.0.0.2").status_code, 400)
        self.assertEqual(
            self.login(email=ANNE, address="10.0.0.2", password=GOOD_PASSWORD).status_code, 200
        )

    def test_the_hour_limit_for_an_address_applies_across_minutes(self):
        self.set_rates(
            {
                ADDRESS_MIN: "100/min",
                ADDRESS_HOUR: "6/hour",
                EMAIL_MIN: "100/min",
                EMAIL_HOUR: "100/hour",
            }
        )
        for number in range(6):
            self.assertEqual(self.login(email=f"user{number}@example.com").status_code, 400)
            self.clock += 70
        response = self.login(email="user7@example.com")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(self.login(email="user7@example.com", address="10.0.0.2").status_code, 400)


class WhileLimitedTests(SignInLimitBase):
    # Case 5
    def test_the_right_password_is_refused_while_limited_and_signs_nobody_in(self):
        for _ in range(3):
            self.login()
        response = self.login(password=GOOD_PASSWORD)
        self.assertEqual(response.status_code, 429)
        self.assertNotIn("sessionid", response.cookies)
        self.assertEqual(self.client.get(ME).status_code, 401)

    def test_a_limited_answer_is_the_same_for_a_right_and_a_wrong_password(self):
        for _ in range(3):
            self.login()
        wrong = self.login()
        right = self.login(password=GOOD_PASSWORD)
        self.assertEqual((wrong.status_code, wrong.json()), (right.status_code, right.json()))
        self.assertEqual(wrong["Retry-After"], right["Retry-After"])

    # Case 6
    def test_a_limited_attempt_does_not_check_the_password(self):
        with mock.patch("quotes.accounts.authenticate", wraps=authenticate) as check:
            self.login()
            self.login()
            self.login()
            self.assertEqual(check.call_count, 3)
            self.assertEqual(self.login(password=GOOD_PASSWORD).status_code, 429)
            self.assertEqual(check.call_count, 3)

    # Case 12
    def test_signing_in_works_again_when_the_minute_has_passed(self):
        for _ in range(3):
            self.login()
        self.assertEqual(self.login(password=GOOD_PASSWORD).status_code, 429)
        self.clock += 61
        response = self.login(password=GOOD_PASSWORD)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(ME).json(), {"email": ANNE})

    def test_still_limited_just_before_the_minute_ends(self):
        for _ in range(3):
            self.login()
        self.clock += 59
        self.assertEqual(self.login(password=GOOD_PASSWORD).status_code, 429)


class NoReadableEmailTests(SignInLimitBase):
    # Case 7
    def bodies(self):
        return [
            {},
            {"password": WRONG_PASSWORD},
            {"email": 7, "password": WRONG_PASSWORD},
            {"email": ["a@b.co"], "password": WRONG_PASSWORD},
            {"email": "", "password": WRONG_PASSWORD},
            {"email": "   ", "password": WRONG_PASSWORD},
        ]

    def test_a_body_without_a_readable_email_is_not_counted_against_any_email(self):
        self.set_rates({EMAIL_MIN: "1/min"})
        for body in self.bodies() * 2:
            response = self.client.post(LOGIN, body, format="json")
            self.assertEqual(response.status_code, 400, body)
            self.assertEqual(response.json(), {"detail": WRONG}, body)

    def test_such_a_body_is_counted_by_address(self):
        self.set_rates({ADDRESS_MIN: "3/min"})
        for number in range(3):
            body = self.bodies()[number]
            self.assertEqual(
                self.client.post(LOGIN, body, format="json", REMOTE_ADDR="10.0.0.1").status_code,
                400,
            )
        self.assertEqual(
            self.client.post(LOGIN, {}, format="json", REMOTE_ADDR="10.0.0.1").status_code, 429
        )

    def test_a_body_that_is_a_list_is_handled_like_no_email(self):
        response = self.client.post(LOGIN, ["x"], format="json")
        self.assertEqual((response.status_code, response.json()), (400, {"detail": WRONG}))

    def test_a_body_that_is_not_json_is_handled_like_no_email_and_counted_by_address(self):
        self.set_rates({ADDRESS_MIN: "2/min", EMAIL_MIN: "1/min"})
        for _ in range(2):
            response = self.client.post(
                LOGIN, data="{not json", content_type="application/json", REMOTE_ADDR="10.0.0.1"
            )
            self.assertEqual((response.status_code, response.json()), (400, {"detail": WRONG}))
        response = self.client.post(
            LOGIN, data="{not json", content_type="application/json", REMOTE_ADDR="10.0.0.1"
        )
        self.assertEqual(response.status_code, 429)

    def test_a_form_encoded_body_is_counted_by_its_email_too(self):
        for _ in range(3):
            self.client.post(LOGIN, {"email": ANNE, "password": WRONG_PASSWORD})
        response = self.client.post(LOGIN, {"email": "ANNE@example.com", "password": GOOD_PASSWORD})
        self.assertEqual(response.status_code, 429)

    def test_the_email_reader_returns_nothing_for_unreadable_values(self):
        for data in ({}, {"email": 7}, {"email": ""}, {"email": " \t"}, ["x"], "text", None):
            self.assertIsNone(_email_in(mock.Mock(data=data)), data)
        self.assertEqual(_email_in(mock.Mock(data={"email": " A@B.co "})), "a@b.co")


class RegistrationLimitTests(SignInLimitBase):
    # Case 8
    def test_the_fourth_registration_in_an_hour_from_one_address_is_429(self):
        for number in range(3):
            self.assertEqual(self.register(email=f"new{number}@example.com").status_code, 201)
            self.client.post(LOGOUT)
        before = get_user_model().objects.count()
        response = self.register(email="new9@example.com")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(get_user_model().objects.count(), before)
        self.assertEqual(self.client.get(ME).status_code, 401)

    def test_a_second_address_is_not_affected(self):
        for number in range(4):
            self.register(email=f"new{number}@example.com")
        self.assertEqual(
            self.register(email="other@example.com", address="10.0.0.2").status_code, 201
        )

    def test_refused_registrations_count_too(self):
        for _ in range(3):
            self.assertEqual(self.register(email="not-an-email").status_code, 400)
        self.assertEqual(self.register(email="not-an-email").status_code, 429)

    def test_the_hour_must_pass_not_the_minute(self):
        for number in range(3):
            self.register(email=f"new{number}@example.com")
            self.client.post(LOGOUT)
        self.clock += 61
        self.assertEqual(self.register(email="new9@example.com").status_code, 429)
        self.clock += 3600
        self.assertEqual(self.register(email="new9@example.com").status_code, 201)

    def test_registration_attempts_do_not_use_up_sign_in_attempts(self):
        for number in range(4):
            self.register(email=f"new{number}@example.com")
        self.assertEqual(self.login().status_code, 400)

    def test_sign_in_attempts_do_not_use_up_registration_attempts(self):
        for _ in range(3):
            self.login()
        self.assertEqual(self.register().status_code, 201)


class OtherEndpointsTests(SignInLimitBase):
    # Case 9
    def test_logout_and_who_am_i_are_never_limited(self):
        self.set_rates({name: "1/min" for name in TEST_RATES})
        for _ in range(6):
            self.assertNotEqual(self.client.post(LOGOUT).status_code, 429)
            self.assertNotEqual(self.client.get(ME).status_code, 429)

    def test_reading_the_sign_in_address_with_get_is_405_and_not_counted(self):
        self.set_rates({ADDRESS_MIN: "2/min"})
        for _ in range(5):
            self.assertEqual(self.client.get(LOGIN).status_code, 405)
            self.assertEqual(self.client.get(REGISTER).status_code, 405)
        self.assertEqual(self.login(email="u1@example.com").status_code, 400)
        self.assertEqual(self.login(email="u2@example.com").status_code, 400)
        self.assertEqual(self.login(email="u3@example.com").status_code, 429)

    def test_the_quoting_endpoints_are_not_slowed_by_exhausted_sign_in_limits(self):
        for _ in range(3):
            self.login()
        self.assertEqual(self.login(password=GOOD_PASSWORD).status_code, 429)
        anne = APIClient()
        anne.force_authenticate(get_user_model().objects.get(username=ANNE))
        with (
            mock.patch("quotes.serializers.get_today", return_value=TODAY),
        ):
            response = anne.post(LIST_URL, request_payload(), format="json")
        self.assertEqual(response.status_code, 201)


class AnswerTests(SignInLimitBase):
    # Case 10
    def test_the_429_has_the_wait_in_the_header_and_the_message(self):
        for _ in range(3):
            self.login()
        response = self.login()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "60")
        self.assertEqual(response.json(), {"detail": attempts(60)})

    def test_the_seconds_shrink_as_the_minute_passes_and_round_up(self):
        for _ in range(3):
            self.login()
        self.clock += 10.2
        response = self.login()
        self.assertEqual(response["Retry-After"], "50")
        self.assertEqual(response.json(), {"detail": attempts(50)})

    def test_a_part_of_a_second_is_one_second(self):
        for _ in range(3):
            self.login()
        self.clock += 59.5
        response = self.login()
        self.assertEqual(response["Retry-After"], "1")
        self.assertEqual(response.json(), {"detail": attempts(1)})

    def test_the_wait_is_the_longest_of_the_limits_that_were_exceeded(self):
        self.set_rates({EMAIL_MIN: "2/min", EMAIL_HOUR: "2/hour"})
        self.login()
        self.clock += 1
        self.login()
        self.clock += 1
        response = self.login()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "3598")
        self.assertEqual(response.json(), {"detail": "Too many attempts. Try again in 60 minutes."})

    def test_the_longest_wait_is_taken_across_the_address_and_the_email_limits(self):
        self.set_rates(
            {
                ADDRESS_MIN: "2/min",
                ADDRESS_HOUR: "100/hour",
                EMAIL_MIN: "100/min",
                EMAIL_HOUR: "2/hour",
            }
        )
        self.login()
        self.clock += 1
        self.login()
        self.clock += 1
        response = self.login()
        self.assertEqual(response["Retry-After"], "3598")

    def test_the_longest_wait_when_the_hour_limit_is_the_one_listed_first(self):
        self.set_rates({EMAIL_MIN: "2/min", EMAIL_HOUR: "2/hour", ADDRESS_MIN: "100/min"})
        self.login()
        self.clock += 30
        self.login()
        response = self.login()
        self.assertEqual(response["Retry-After"], str(3600 - 30))

    def test_the_registration_429_has_the_same_shape(self):
        for number in range(3):
            self.register(email=f"new{number}@example.com")
        response = self.register(email="new9@example.com")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "3600")
        self.assertEqual(response.json(), {"detail": "Too many attempts. Try again in 60 minutes."})

    def test_a_lowered_rate_still_gives_a_wait(self):
        for _ in range(3):
            self.login()
        self.set_rates({EMAIL_MIN: "1/min"})
        response = self.login()
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response["Retry-After"], "60")

    def test_other_errors_are_unchanged(self):
        response = self.login()
        self.assertEqual((response.status_code, response.json()), (400, {"detail": WRONG}))
        self.assertNotIn("Retry-After", response)

    def test_the_wording_of_the_wait(self):
        cases = {
            1: "Too many attempts. Try again in 1 second.",
            2: "Too many attempts. Try again in 2 seconds.",
            119: "Too many attempts. Try again in 119 seconds.",
            120: "Too many attempts. Try again in 2 minutes.",
            121: "Too many attempts. Try again in 3 minutes.",
            3598: "Too many attempts. Try again in 60 minutes.",
            3600: "Too many attempts. Try again in 60 minutes.",
        }
        for seconds, message in cases.items():
            self.assertEqual(attempts_message(seconds), message, seconds)


class KeysTests(SignInLimitBase):
    # Case 11
    def test_the_cache_keys_hold_no_part_of_the_email_address(self):
        self.login(email="Anne.Example.Person@Example.com")
        keys = [str(key) for key in cache._cache]
        self.assertTrue(keys)
        for key in keys:
            lowered = key.lower()
            for part in ("anne", "example", "person", "@"):
                self.assertNotIn(part, lowered)

    def test_the_key_holds_the_hash_of_the_normalised_email(self):
        self.login(email="  ANNE@example.com ")
        wanted = hashlib.sha256(b"anne@example.com").hexdigest()
        self.assertTrue(any(wanted in str(key) for key in cache._cache))


class SettingsTests(SignInLimitBase):
    # Case 13
    def test_changing_the_setting_changes_the_limit(self):
        self.set_rates({EMAIL_MIN: "1/min"})
        self.assertEqual(self.login().status_code, 400)
        self.assertEqual(self.login().status_code, 429)

    def test_a_larger_rate_allows_more(self):
        self.set_rates({EMAIL_MIN: "5/min", EMAIL_HOUR: "9/hour"})
        for _ in range(5):
            self.assertEqual(self.login().status_code, 400)
        self.assertEqual(self.login().status_code, 429)

    def test_the_rates_the_project_ships_with(self):
        rates = project_settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        self.assertEqual(
            rates,
            {
                "quotes-write": "20/min",
                "previews": "120/min",
                EMAIL_MIN: "5/min",
                EMAIL_HOUR: "30/hour",
                ADDRESS_MIN: "20/min",
                ADDRESS_HOUR: "100/hour",
                REGISTER_HOUR: "10/hour",
            },
        )

    def test_the_throttles_are_not_switched_off_for_tests(self):
        from quotes.accounts import LoginView, RegisterView

        self.assertEqual(
            [c.__name__ for c in LoginView.throttle_classes],
            [
                "LoginAddressMinuteThrottle",
                "LoginAddressHourThrottle",
                "LoginEmailMinuteThrottle",
                "LoginEmailHourThrottle",
            ],
        )
        self.assertEqual(
            [c.__name__ for c in RegisterView.throttle_classes], ["RegisterAddressHourThrottle"]
        )


class CsrfOrderTests(SignInLimitBase):
    # Case 15
    def test_a_missing_csrf_token_is_still_403_and_is_not_counted(self):
        strict = APIClient(enforce_csrf_checks=True)
        for _ in range(6):
            response = self.login(client=strict)
            self.assertEqual(response.status_code, 403)
        for _ in range(3):
            self.assertEqual(self.login().status_code, 400)
        self.assertEqual(self.login().status_code, 429)

    def test_a_limited_caller_without_a_token_is_403_not_429(self):
        for _ in range(3):
            self.login()
        strict = APIClient(enforce_csrf_checks=True)
        self.assertEqual(self.login(client=strict).status_code, 403)


class SchemaTests(SignInLimitBase):
    # Case 16
    def schema(self):
        response = self.client.get("/api/schema/")
        self.assertEqual(response.status_code, 200)
        return yaml.safe_load(response.content)

    def test_login_and_register_list_a_429_with_a_retry_after_header(self):
        paths = self.schema()["paths"]
        for path in ("/api/auth/login/", "/api/auth/register/"):
            response = paths[path]["post"]["responses"]["429"]
            self.assertEqual(response["headers"]["Retry-After"]["schema"], {"type": "integer"})
            self.assertIn("application/json", response["content"])
            self.assertNotIn("last minute", response["description"])

    def test_logout_and_me_list_no_429(self):
        paths = self.schema()["paths"]
        self.assertNotIn("429", paths["/api/auth/logout/"]["post"]["responses"])
        self.assertNotIn("429", paths["/api/auth/me/"]["get"]["responses"])
