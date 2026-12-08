"""Rate limits on quoting (Slice 16, decisions D-061 to D-066).

Two limits, both counted in Django's cache:

- `quotes-write`: the two requests that write rows (`POST /api/quote-requests/` and
  `POST /api/quote-requests/<id>/quotes/`) share one count for each signed-in account.
- `previews`: the two requests that calculate for anyone (`POST /api/class-preview/` and
  `POST /api/price-preview/`) share one count, for the account when signed in, otherwise for the
  client address.

The rates are read from `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` each time, so they live in
settings. A limited request is a 429 with a `Retry-After` header and a plain message.
"""

from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework.exceptions import Throttled
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import exception_handler as drf_exception_handler

from .schema_serializers import ErrorDetailSerializer

WRITE_SCOPE = "quotes-write"
PREVIEW_SCOPE = "previews"


def too_fast_message(seconds: int) -> str:
    unit = "second" if seconds == 1 else "seconds"
    return f"You are sending requests too fast. Try again in {seconds} {unit}."


class _ByAccountOrAddress(SimpleRateThrottle):
    """Counts per signed-in account, or per client address when nobody is signed in.

    The two kinds of name are written differently so an account number can never be mistaken
    for an address.
    """

    scope = ""

    def get_rate(self):
        return api_settings.DEFAULT_THROTTLE_RATES[self.scope]

    def wait(self):
        # DRF cannot say how long to wait when the rate was lowered while more requests than the
        # new rate allows are still counted; the whole window is a safe answer then.
        return super().wait() or self.duration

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


def exception_handler(exc, context):
    """The project's error handler: DRF's own, except that a limited request gets our message.

    DRF already rounds the wait up to whole seconds and sends it as `Retry-After`; the message in
    the body gives the same number in plain words.
    """
    response = drf_exception_handler(exc, context)
    if isinstance(exc, Throttled) and response is not None:
        response.data = {"detail": too_fast_message(max(1, exc.wait or 1))}
    return response


TOO_MANY_REQUESTS = OpenApiResponse(
    ErrorDetailSerializer,
    description="Too many requests in the last minute. Wait the number of seconds in Retry-After.",
)
RETRY_AFTER = OpenApiParameter(
    "Retry-After",
    int,
    location=OpenApiParameter.HEADER,
    response=[429],
    description="Whole seconds to wait before trying again (at least 1).",
)
