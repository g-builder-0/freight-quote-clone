"""Slice 19: the test run hashes passwords fast; real use keeps Django's default hasher.

Hashing is slow on purpose (0.77 s per hash with PBKDF2 here) and nearly every test builds a
signed-in shipper, so the test runner switches to a fast hasher for the run only. These tests fail
if that switch is missing, if it leaks into `settings.py`, or if the real hasher is never used.
See docs/slices/slice_19_faster_back_end_tests.md.
"""

import importlib
from unittest import mock

from django.conf import global_settings, settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import PBKDF2PasswordHasher, check_password, make_password
from django.test import SimpleTestCase, override_settings
from django.test.runner import DiscoverRunner
from rest_framework.test import APIClient

from quotes.tests.accounts_helpers import CacheClearingAPITestCase

GOOD = "correct-horse-battery-9"
REGISTER = "/api/auth/register/"
LOGIN = "/api/auth/login/"
ME = "/api/auth/me/"
WRONG = "The email or password is not right."


class TestRunUsesFastHasherTests(SimpleTestCase):
    def test_1_a_hash_made_during_the_run_is_md5_and_verifies(self):
        encoded = make_password(GOOD)
        self.assertTrue(encoded.startswith("md5$"), encoded.split("$")[0])
        self.assertTrue(check_password(GOOD, encoded))
        self.assertFalse(check_password(GOOD + "x", encoded))


class RealUseKeepsDjangoDefaultTests(SimpleTestCase):
    def test_2_settings_py_defines_no_password_hashers(self):
        module = importlib.import_module("freight_quote_clone.settings")
        self.assertFalse(hasattr(module, "PASSWORD_HASHERS"))

    def test_3_the_default_list_starts_with_pbkdf2(self):
        self.assertEqual(
            global_settings.PASSWORD_HASHERS[0],
            "django.contrib.auth.hashers.PBKDF2PasswordHasher",
        )

    def test_4_the_default_list_hashes_and_verifies_with_pbkdf2(self):
        with override_settings(PASSWORD_HASHERS=global_settings.PASSWORD_HASHERS):
            encoded = make_password(GOOD)
            self.assertTrue(encoded.startswith("pbkdf2_sha256$"), encoded.split("$")[0])
            self.assertTrue(check_password(GOOD, encoded))
            self.assertFalse(check_password(GOOD + "x", encoded))


class RunnerTests(SimpleTestCase):
    def test_5_the_runner_is_configured_and_restores_the_setting(self):
        from freight_quote_clone.test_runner import FAST_HASHERS, FastPasswordTestRunner

        self.assertEqual(
            settings.TEST_RUNNER, "freight_quote_clone.test_runner.FastPasswordTestRunner"
        )
        self.assertTrue(issubclass(FastPasswordTestRunner, DiscoverRunner))
        before = list(settings.PASSWORD_HASHERS)
        # Django refuses to set the test environment up twice, so its own part is stubbed out and
        # only what the runner adds is run, starting from Django's default list.
        with (
            override_settings(PASSWORD_HASHERS=global_settings.PASSWORD_HASHERS),
            mock.patch.object(DiscoverRunner, "setup_test_environment"),
            mock.patch.object(DiscoverRunner, "teardown_test_environment"),
        ):
            runner = FastPasswordTestRunner()
            runner.setup_test_environment()
            self.assertEqual(settings.PASSWORD_HASHERS, FAST_HASHERS)
            runner.teardown_test_environment()
            self.assertEqual(settings.PASSWORD_HASHERS, global_settings.PASSWORD_HASHERS)
        self.assertEqual(list(settings.PASSWORD_HASHERS), before)


@override_settings(PASSWORD_HASHERS=global_settings.PASSWORD_HASHERS)
class RealHasherEndToEndTests(CacheClearingAPITestCase):
    """The whole account path with Django's default (PBKDF2) hasher, as in real use. Each real hash
    or check takes about 0.77 s, so these are few and each does as little hashing as it can."""

    def sign_in(self, email, password, client=None):
        client = client or APIClient()
        return client, client.post(LOGIN, {"email": email, "password": password}, format="json")

    def test_6_register_then_sign_in_works_with_the_real_hasher(self):
        response = self.client.post(
            REGISTER, {"email": "anne@example.com", "password": GOOD}, format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        user = get_user_model().objects.get()
        self.assertTrue(user.password.startswith("pbkdf2_sha256$"), user.password.split("$")[0])
        self.assertNotIn(GOOD, user.password)

        client, right = self.sign_in("anne@example.com", GOOD)
        self.assertEqual(right.status_code, 200, right.data)
        self.assertEqual(client.get(ME).json(), {"email": "anne@example.com"})
        _, wrong = self.sign_in("anne@example.com", GOOD + "x")
        self.assertEqual(wrong.status_code, 400)
        self.assertEqual(wrong.json(), {"detail": WRONG})

    def test_7_an_unknown_email_gets_the_same_answer_as_a_wrong_password(self):
        get_user_model().objects.create_user("anne@example.com", "anne@example.com", GOOD)
        _, wrong = self.sign_in("anne@example.com", GOOD + "x")
        _, unknown = self.sign_in("nobody@example.com", GOOD)
        self.assertEqual((wrong.status_code, wrong.json()), (400, {"detail": WRONG}))
        self.assertEqual((unknown.status_code, unknown.json()), (400, {"detail": WRONG}))

    def test_8_an_account_with_an_unusable_password_cannot_sign_in(self):
        # The legacy account made by migration 0008 is created with make_password(None).
        users = get_user_model().objects
        users.create(
            username="old@example.invalid",
            email="old@example.invalid",
            password=make_password(None),
        )
        user = users.get()
        self.assertFalse(user.has_usable_password())
        self.assertFalse(check_password(GOOD, user.password))
        _, response = self.sign_in("old@example.invalid", GOOD)
        self.assertEqual((response.status_code, response.json()), (400, {"detail": WRONG}))

    def test_9_an_older_weaker_hash_still_signs_in_and_is_upgraded(self):
        old = PBKDF2PasswordHasher().encode(GOOD, "testsalt", iterations=1000)
        users = get_user_model().objects
        users.create(username="anne@example.com", email="anne@example.com", password=old)
        client, response = self.sign_in("anne@example.com", GOOD)
        self.assertEqual(response.status_code, 200, response.data)
        user = users.get()
        self.assertNotEqual(user.password, old)
        current = f"pbkdf2_sha256${PBKDF2PasswordHasher.iterations}$"
        self.assertTrue(user.password.startswith(current), user.password.split("$")[:2])
        self.assertTrue(check_password(GOOD, user.password))
