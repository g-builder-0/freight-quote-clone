"""The sign-in checks that every API view uses (Slice 8).

Kept apart from `accounts.py` because DRF's settings import these classes while its own views
module is still loading; this file therefore imports nothing from `rest_framework.views`.
"""

from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotAuthenticated
from rest_framework.permissions import BasePermission

SIGN_IN_MESSAGE = "Sign in to continue."


class SessionAuthentication401(SessionAuthentication):
    """Session sign-in that answers 401 (not 403) when nobody is signed in.

    DRF turns "not authenticated" into 403 unless the authentication class names a challenge
    for the `WWW-Authenticate` header. Browsers ignore this unknown scheme, so no pop-up appears.
    """

    def authenticate_header(self, request):
        return "Session"


class CsrfCheckedSession(SessionAuthentication401):
    """The same, but the CSRF token is checked even when nobody is signed in yet."""

    def authenticate(self, request):
        self.enforce_csrf(request)
        return super().authenticate(request)


class SignInRequired(BasePermission):
    """The default permission: a signed-in account, or 401 with a plain message."""

    def has_permission(self, request, view):
        if request.user and request.user.is_authenticated:
            return True
        raise NotAuthenticated(SIGN_IN_MESSAGE)


def normalise_email(value: str) -> str:
    """The one rule for comparing emails: trimmed and lower-cased. The account lookup and the
    sign-in limits (Slice 17) both use it, so they can never disagree about who is who."""
    return value.strip().lower()
