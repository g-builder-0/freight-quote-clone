"""Accounts (Slice 8): create an account, sign in, sign out, who is signed in.

Sign-in is a Django session cookie. Every request from a signed-in session must carry the CSRF
token (Django's `SessionAuthentication` enforces that); the three sign-in endpoints enforce it
too, even before anyone is signed in, so a page on another site cannot sign a shipper in to
someone else's account. "Not signed in" answers 401, not DRF's default 403.
"""

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .signin import CsrfCheckedSession, normalise_email
from .throttling import (
    RETRY_AFTER,
    TOO_MANY_ATTEMPTS,
    LoginAddressHourThrottle,
    LoginAddressMinuteThrottle,
    LoginEmailHourThrottle,
    LoginEmailMinuteThrottle,
    RegisterAddressHourThrottle,
    attempts_message,
)

BACKEND = "django.contrib.auth.backends.ModelBackend"
WRONG_SIGN_IN = "The email or password is not right."
# The account the migration gives to quote requests that existed before accounts did.
LEGACY_EMAIL = "legacy@example.invalid"


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(
        max_length=150, error_messages={"invalid": "Enter a valid email address."}
    )
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)

    def validate_email(self, value):
        email = normalise_email(value)
        users = get_user_model().objects
        if email == LEGACY_EMAIL or users.filter(username=email).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return email

    def validate(self, attrs):
        # Checked together so the "too similar to the email" rule can see the email.
        user = get_user_model()(username=attrs["email"], email=attrs["email"])
        try:
            validate_password(attrs["password"], user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error
        return attrs


class EmailResponseSerializer(serializers.Serializer):
    email = serializers.EmailField()


class SignInBodySerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField()


def _wrong_sign_in():
    return Response({"detail": WRONG_SIGN_IN}, status=status.HTTP_400_BAD_REQUEST)


class RegisterView(APIView):
    authentication_classes = [CsrfCheckedSession]
    permission_classes = [AllowAny]
    # Slice 17: ten registrations an hour from one address, counted whether or not they work.
    throttle_classes = [RegisterAddressHourThrottle]
    throttle_message = staticmethod(attempts_message)

    @extend_schema(
        auth=[],  # open to everyone; the CSRF token is the only check
        request=RegisterSerializer,
        responses={
            201: EmailResponseSerializer,
            400: OpenApiResponse(description="Not accepted."),
            429: TOO_MANY_ATTEMPTS,
        },
        parameters=[RETRY_AFTER],
    )
    def post(self, request):
        """Create an account and sign in. Body: {"email", "password"}."""
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        user = get_user_model().objects.create_user(
            username=email, email=email, password=serializer.validated_data["password"]
        )
        login(request, user, backend=BACKEND)
        return Response({"email": user.email}, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    authentication_classes = [CsrfCheckedSession]
    permission_classes = [AllowAny]
    # Slice 17: per address and per email, a minute and an hour each. Every attempt counts, and
    # the limits are checked before the password, so a limited caller learns nothing about it.
    throttle_classes = [
        LoginAddressMinuteThrottle,
        LoginAddressHourThrottle,
        LoginEmailMinuteThrottle,
        LoginEmailHourThrottle,
    ]
    throttle_message = staticmethod(attempts_message)

    @extend_schema(
        auth=[],
        request=SignInBodySerializer,
        responses={
            200: EmailResponseSerializer,
            400: OpenApiResponse(description="Not accepted."),
            429: TOO_MANY_ATTEMPTS,
        },
        parameters=[RETRY_AFTER],
    )
    def post(self, request):
        """Sign in. Body: {"email", "password"}. One message for every failure, so the answer does
        not reveal which emails have accounts."""
        data = request.data if isinstance(request.data, dict) else {}
        email, password = data.get("email"), data.get("password")
        if not isinstance(email, str) or not isinstance(password, str):
            return _wrong_sign_in()
        user = authenticate(request, username=normalise_email(email), password=password)
        if user is None:
            return _wrong_sign_in()
        login(request, user, backend=BACKEND)
        return Response({"email": user.email})


class LogoutView(APIView):
    authentication_classes = [CsrfCheckedSession]
    permission_classes = [AllowAny]

    @extend_schema(
        auth=[], request=None, responses={204: OpenApiResponse(description="Signed out.")}
    )
    def post(self, request):
        """End the session. Not an error when nobody is signed in."""
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MeView(APIView):
    """Who is signed in. Also sets the CSRF cookie the front end reads, even when it answers 401."""

    @extend_schema(responses={200: EmailResponseSerializer})
    def get(self, request):
        return Response({"email": request.user.email})
