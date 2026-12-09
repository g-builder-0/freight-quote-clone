"""Rate limits on quoting (Slice 16, D-061 to D-066) and on sign-in and registration (Slice 17,
D-067 to D-073).

Two limits, both counted in Django's cache:

- `quotes-write`: the two requests that write rows (`POST /api/quote-requests/` and
  `POST /api/quote-requests/<id>/quotes/`) share one count for each signed-in account.
- `previews`: the two requests that calculate for anyone (`POST /api/class-preview/` and
  `POST /api/price-preview/`) share one count, for the account when signed in, otherwise for the
  client address.

The rates are read from `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` each time, so they live in
settings. A limited request is a 429 with a `Retry-After` header and a plain message.

Slice 17 adds limits on `POST /api/auth/login/` (per email and per client address, a minute and an
hour each) and on `POST /api/auth/register/` (per client address, an hour). Every attempt counts,
successful or not, and the limits are checked before the password. DRF evaluates every throttle of
a view and answers with the longest wait among those that were exceeded (D-071).
"""

import hashlib
import math
from collections.abc import Mapping

from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework.exceptions import ParseError, Throttled
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import exception_handler as drf_exception_handler

from .schema_serializers import ErrorDetailSerializer
from .signin import normalise_email

WRITE_SCOPE = "quotes-write"
PREVIEW_SCOPE = "previews"
LOGIN_EMAIL_MINUTE_SCOPE = "login-email-minute"
LOGIN_EMAIL_HOUR_SCOPE = "login-email-hour"
LOGIN_ADDRESS_MINUTE_SCOPE = "login-address-minute"
LOGIN_ADDRESS_HOUR_SCOPE = "login-address-hour"
REGISTER_ADDRESS_HOUR_SCOPE = "register-address-hour"


def too_fast_message(seconds: int) -> str:
    unit = "second" if seconds == 1 else "seconds"
    return f"You are sending requests too fast. Try again in {seconds} {unit}."


def attempts_message(seconds: int) -> str:
    """The 429 message for sign-in and registration; minutes (rounded up) from two minutes on."""
    if seconds >= 120:
        return f"Too many attempts. Try again in {math.ceil(seconds / 60)} minutes."
    unit = "second" if seconds == 1 else "seconds"
    return f"Too many attempts. Try again in {seconds} {unit}."


class _Live(SimpleRateThrottle):
    """A throttle whose rate is read from settings on every request."""

    scope = ""

    def get_rate(self):
        return api_settings.DEFAULT_THROTTLE_RATES[self.scope]

    def wait(self):
        # DRF cannot say how long to wait when the rate was lowered while more requests than the
        # new rate allows are still counted; the whole window is a safe answer then.
        return super().wait() or self.duration


class _ByAccountOrAddress(_Live):
    """Counts per signed-in account, or per client address when nobody is signed in.

    The two kinds of name are written differently so an account number can never be mistaken
    for an address.
    """

    def get_cache_key(self, request, view):
        user = request.user
        if user is not None and user.is_authenticated:
            ident = f"account-{user.pk}"
        else:
            ident = f"address-{self.get_ident(request)}"
        return self.cache_format % {"scope": self.scope, "ident": ident}


class QuotesWriteThrottle(_ByAccountOrAddress):
    """Counts only the POSTs of the quote-request viewset; reading is never limited."""

    scope = WRITE_SCOPE

    def allow_request(self, request, view):
        if request.method != "POST":
            return True
        return super().allow_request(request, view)


class PreviewThrottle(_ByAccountOrAddress):
    scope = PREVIEW_SCOPE


class _PostOnly(_Live):
    """Counts only POSTs; a GET to a POST-only address is a 405 and is not counted."""

    def allow_request(self, request, view):
        if request.method != "POST":
            return True
        return super().allow_request(request, view)


class _ByAddress(_PostOnly):
    def get_cache_key(self, request, view):
        return self.cache_format % {
            "scope": self.scope,
            "ident": f"address-{self.get_ident(request)}",
        }


def _email_in(request):
    """The email in the body, trimmed and lower-cased as the account lookup does, or None.

    None when the body has no readable email: a body that is not JSON or a form, not an object,
    or whose email is missing, not text, or empty.
    """
    try:
        data = request.data
    except ParseError:
        return None
    if not isinstance(data, Mapping):
        return None
    value = data.get("email")
    if not isinstance(value, str):
        return None
    return normalise_email(value) or None


class _ByEmail(_PostOnly):
    """Counts per email. The key holds a SHA-256 hash, so the cache never holds the address, and
    a body with no readable email is not counted here (the address limits count it)."""

    def get_cache_key(self, request, view):
        email = _email_in(request)
        if email is None:
            return None
        digest = hashlib.sha256(email.encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}


class LoginAddressMinuteThrottle(_ByAddress):
    scope = LOGIN_ADDRESS_MINUTE_SCOPE


class LoginAddressHourThrottle(_ByAddress):
    scope = LOGIN_ADDRESS_HOUR_SCOPE


class LoginEmailMinuteThrottle(_ByEmail):
    scope = LOGIN_EMAIL_MINUTE_SCOPE


class LoginEmailHourThrottle(_ByEmail):
    scope = LOGIN_EMAIL_HOUR_SCOPE


class RegisterAddressHourThrottle(_ByAddress):
    scope = REGISTER_ADDRESS_HOUR_SCOPE


def exception_handler(exc, context):
    """The project's error handler: DRF's own, except that a limited request gets our message.

    DRF already rounds the wait up to whole seconds and sends it as `Retry-After`; the message in
    the body gives the same number in plain words. A view may name its own wording with a
    `throttle_message` function (sign-in and registration do).
    """
    response = drf_exception_handler(exc, context)
    if isinstance(exc, Throttled) and response is not None:
        say = getattr(context.get("view"), "throttle_message", too_fast_message)
        response.data = {"detail": say(max(1, exc.wait or 1))}
    return response


TOO_MANY_REQUESTS = OpenApiResponse(
    ErrorDetailSerializer,
    description="Too many requests in the last minute. Wait the number of seconds in Retry-After.",
)
TOO_MANY_ATTEMPTS = OpenApiResponse(
    ErrorDetailSerializer,
    description="Too many attempts. Wait the number of seconds in Retry-After.",
)
RETRY_AFTER = OpenApiParameter(
    "Retry-After",
    int,
    location=OpenApiParameter.HEADER,
    response=[429],
    description="Whole seconds to wait before trying again (at least 1).",
)
