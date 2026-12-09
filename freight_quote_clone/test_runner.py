"""The test runner: the same as Django's, with a fast password hasher for the run (Slice 19).

Django's default hasher (PBKDF2, 1,200,000 rounds) is slow on purpose: 0.77 s per hash here. Nearly
every test builds a signed-in shipper, which hashes a password, so the whole suite spent most of
its time hashing. The test runs use MD5 instead. This is only for tests: `settings.py` sets no
hasher, so real use keeps Django's default, and `quotes/tests/test_password_hashing.py` checks that.
"""

from django.test import override_settings
from django.test.runner import DiscoverRunner

FAST_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]


class FastPasswordTestRunner(DiscoverRunner):
    def setup_test_environment(self, **kwargs):
        super().setup_test_environment(**kwargs)
        self._fast_hashers = override_settings(PASSWORD_HASHERS=FAST_HASHERS)
        self._fast_hashers.enable()

    def teardown_test_environment(self, **kwargs):
        self._fast_hashers.disable()
        super().teardown_test_environment(**kwargs)
