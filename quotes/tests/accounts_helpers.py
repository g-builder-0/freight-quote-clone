"""Shared builders for tests that need a signed-in shipper (Slice 8)."""

from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APITestCase

GOOD_PASSWORD = "correct-horse-battery-9"
DEFAULT_EMAIL = "shipper@example.com"


def make_user(email: str = DEFAULT_EMAIL, password: str = GOOD_PASSWORD):
    """The shipper account with this email (made if it does not exist yet)."""
    users = get_user_model().objects
    user = users.filter(username=email).first()
    if user is None:
        user = users.create_user(username=email, email=email, password=password)
    return user


class CacheClearingAPITestCase(APITestCase):
    """For tests of the account endpoints, which are limited (Slice 17): each test starts with an
    empty cache so one test's attempts never count against the next one's."""

    def _pre_setup(self):
        super()._pre_setup()
        cache.clear()


class SignedInAPITestCase(APITestCase):
    """An API test case whose client is already signed in as the default shipper.

    Signing in happens before `setUp`, so a subclass that defines its own `setUp` without calling
    `super()` is still signed in. `self.user` is that shipper; `make_request` gives new requests
    to the same shipper unless told otherwise.
    """

    def _pre_setup(self):
        super()._pre_setup()
        # The request counts of the rate limits (Slice 16) live in the cache, which every test in
        # the run shares, and the test database gives each test's shipper the same id. Starting
        # each test with an empty cache keeps one test's requests out of the next one's count.
        cache.clear()
        self.user = make_user()
        self.client.force_authenticate(self.user)
