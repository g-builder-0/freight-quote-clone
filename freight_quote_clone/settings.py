"""
Django settings for the freight_quote_clone project.

Secrets and per-machine values come from real environment variables first, then from a
local .env file (see .env.example), then from the defaults below (python-decouple).
"""

from pathlib import Path

from decouple import Csv, config

from quotes.carrier_webhooks import parse_secrets

BASE_DIR = Path(__file__).resolve().parent.parent

# No default on purpose: a missing SECRET_KEY should fail loudly, not fall back to a shared key.
SECRET_KEY = config("SECRET_KEY")

DEBUG = config("DEBUG", default=False, cast=bool)

ALLOWED_HOSTS = config("ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=Csv())

# Sign-in is a session cookie and every change from a signed-in session needs the CSRF token.
# In development the page comes from Vite (port 5173), which forwards /api to Django; the browser
# names that address as the origin of each request, so Django must trust it.
CSRF_TRUSTED_ORIGINS = config(
    "CSRF_TRUSTED_ORIGINS",
    default="http://localhost:5173,http://127.0.0.1:5173" if DEBUG else "",
    cast=Csv(),
)


# Application definition

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "drf_spectacular",
    "quotes",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "freight_quote_clone.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "freight_quote_clone.wsgi.application"


# Database

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}


# Password validation

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]


# Internationalization
# The pickup-date rule is defined as "today in America/Chicago" (see the Slice 1 spec), so the
# time zone is fixed here rather than read from the environment.

LANGUAGE_CODE = "en-us"

TIME_ZONE = "America/Chicago"

USE_I18N = True

USE_TZ = True


# Static files

STATIC_URL = "static/"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# Django REST Framework

REST_FRAMEWORK = {
    # Slice 8: a signed-in session is required unless a view says otherwise (401 when not).
    "DEFAULT_AUTHENTICATION_CLASSES": ["quotes.signin.SessionAuthentication401"],
    "DEFAULT_PERMISSION_CLASSES": ["quotes.signin.SignInRequired"],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Slice 16: limits on the requests that write quotes or run the pricing engine for anyone.
    # The counts live in Django's default memory cache (see the README for what that means).
    # Slice 17: sign-in is limited per email and per client address, registration per address.
    "DEFAULT_THROTTLE_RATES": {
        "quotes-write": "20/min",
        "previews": "120/min",
        "login-email-minute": "5/min",
        "login-email-hour": "30/hour",
        "login-address-minute": "20/min",
        "login-address-hour": "100/hour",
        "register-address-hour": "10/hour",
    },
    "EXCEPTION_HANDLER": "quotes.throttling.exception_handler",
}

# The OpenAPI schema (Slice 5). The committed copy is docs/openapi.yaml; regenerate it with
# `python manage.py spectacular --file docs/openapi.yaml`. A test fails if it is out of date.
SPECTACULAR_SETTINGS = {
    "TITLE": "Freight Quote Clone API",
    "VERSION": "1.0.0",
    # GET /api/schema/ serves the schema but is not described in it.
    "SERVE_INCLUDE_SCHEMA": False,
    # The origin and destination location types share one list of choices: one enum, not two.
    "ENUM_NAME_OVERRIDES": {
        "LocationTypeEnum": "quotes.models.LocationType",
        # The booking's `status` field and the list's `?status=` filter share one list of values.
        "BookingStatusEnum": "quotes.models.BookingStatus",
        # Slice 10: tracking events and carrier updates share the three tracking statuses.
        "TrackingEventStatusEnum": "quotes.models.TRACKING_STATUSES",
    },
    # Slice 8: list the 401 answer on every operation that needs a sign-in.
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
        "quotes.schema_extensions.add_not_signed_in_response",
    ],
}

# Slice 10: carriers report progress to POST /api/carrier-updates/, signed with a secret each.
# Format: `mid=secret1,fast=secret2`. Empty (the default) means every request is refused.
CARRIER_WEBHOOK_SECRETS = parse_secrets(config("CARRIER_WEBHOOK_SECRETS", default=""))
# How far a request's timestamp may be from our clock, in seconds, before it is refused.
CARRIER_WEBHOOK_TOLERANCE_SECONDS = 300

# Slice 19: `manage.py test` uses a fast password hasher for the run only (real use keeps Django's
# default). PASSWORD_HASHERS must stay unset here; quotes/tests/test_password_hashing.py checks it.
TEST_RUNNER = "freight_quote_clone.test_runner.FastPasswordTestRunner"
