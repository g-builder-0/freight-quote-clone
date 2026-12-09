"""Tests for the OpenAPI schema (Slice 5 backend change 5).

The cases are in docs/slices/slice_05_openapi_schema.md. They check the shape of the schema
against what the API really does: every expected value is a fact of the code, not a new rule.
"""

import io
import pathlib
import tempfile
from datetime import UTC, date, datetime
from unittest import mock

import yaml
from django.conf import settings
from django.core.management import call_command
from drf_spectacular.drainage import reset_generator_stats
from rest_framework.test import APIClient

from quotes import contacts
from quotes.bill_of_lading import build_labels
from quotes.models import Booking, TariffVersion
from quotes.services import create_quotes
from quotes.tests.accounts_helpers import GOOD_PASSWORD, SignedInAPITestCase
from quotes.tests.quote_helpers import NOW, make_request
from quotes.tests.test_api import TODAY, request_payload
from quotes.tests.test_booking_api import DANA, MARCUS, BookingApiBase
from quotes.tests.test_booking_service import INSTRUCTIONS, case_1_request
from quotes.tests.test_class_preview import preview_input
from quotes.tests.test_price_preview import body_example_1

SCHEMA_URL = "/api/schema/"
COMMITTED = pathlib.Path(settings.BASE_DIR) / "docs" / "openapi.yaml"
METHODS = ("get", "post", "put", "patch", "delete")
TITLE = "Freight Quote Clone API"
VERSION = "1.0.0"

BOOKINGS = "/api/bookings/"
BOOK = "/api/quotes/{id}/bookings/"
CANCEL = "/api/bookings/{id}/cancel/"
BOL = "/api/bookings/{id}/bill-of-lading/"
LABELS = "/api/bookings/{id}/labels/"
EVENTS = "/api/bookings/{id}/events/"
QUOTES_OF_REQUEST = "/api/quote-requests/{id}/quotes/"
PRICE_PREVIEW = "/api/price-preview/"
REGISTER = "/api/auth/register/"
LOGIN = "/api/auth/login/"
LOGOUT = "/api/auth/logout/"
ME = "/api/auth/me/"
CARRIER = "/api/carrier-updates/"

EXPECTED_OPERATIONS = {
    ("GET", "/api/quote-requests/"),
    ("POST", "/api/quote-requests/"),
    ("GET", "/api/quote-requests/{id}/"),
    ("GET", QUOTES_OF_REQUEST),
    ("POST", QUOTES_OF_REQUEST),
    ("GET", "/api/quotes/{id}/"),
    ("POST", BOOK),
    ("GET", BOOKINGS),
    ("GET", "/api/bookings/{id}/"),
    ("GET", BOL),
    ("GET", LABELS),
    ("GET", EVENTS),
    ("POST", CANCEL),
    ("POST", "/api/class-preview/"),
    ("GET", "/api/limits/"),
    ("GET", "/api/pickup-dates/"),  # Slice 20
    ("POST", PRICE_PREVIEW),
    ("POST", REGISTER),
    ("POST", LOGIN),
    ("POST", LOGOUT),
    ("GET", ME),
    ("POST", CARRIER),
    # Slice 15: the shipper's saved contacts.
    ("GET", "/api/saved-contacts/"),
    ("POST", "/api/saved-contacts/"),
    ("GET", "/api/saved-contacts/{id}/"),
    ("PUT", "/api/saved-contacts/{id}/"),
    ("PATCH", "/api/saved-contacts/{id}/"),
    ("DELETE", "/api/saved-contacts/{id}/"),
}
# The operations anyone can call without signing in; every other operation lists a 401.
OPEN_OPERATIONS = {
    ("POST", "/api/class-preview/"),
    ("GET", "/api/limits/"),
    ("GET", "/api/pickup-dates/"),
    ("POST", PRICE_PREVIEW),
    ("POST", REGISTER),
    ("POST", LOGIN),
    ("POST", LOGOUT),
    ("POST", CARRIER),
}
# Open to everyone, but it still lists a 401 for a missing or wrong signature (Slice 10).
SIGNED_BY_CARRIER = ("POST", CARRIER)

_CACHE = {}


def get_schema(test):
    """The schema as the endpoint serves it (JSON form). It does not depend on any data."""
    if "schema" not in _CACHE:
        response = test.client.get(SCHEMA_URL, {"format": "json"})
        test.assertEqual(response.status_code, 200)
        _CACHE["schema"] = response.json()
    return _CACHE["schema"]


def generate_to_bytes():
    """Run the same command that writes the committed file, and return what it wrote."""
    reset_generator_stats()
    with tempfile.TemporaryDirectory() as folder:
        target = pathlib.Path(folder) / "openapi.yaml"
        call_command(
            "spectacular", "--file", str(target), stdout=io.StringIO(), stderr=io.StringIO()
        )
        return target.read_bytes()


def resolve(schema, node):
    """Follow $ref (and a single-item allOf wrapper) to the schema object itself."""
    while True:
        if "$ref" in node:
            node = schema["components"]["schemas"][node["$ref"].rsplit("/", 1)[1]]
        elif len(node.get("allOf", [])) == 1:
            node = node["allOf"][0]
        else:
            return node


def operation(schema, method, path):
    return schema["paths"][path][method.lower()]


def request_body(schema, method, path):
    content = operation(schema, method, path)["requestBody"]["content"]["application/json"]
    return resolve(schema, content["schema"])


def response_body(schema, method, path, status):
    content = operation(schema, method, path)["responses"][str(status)]["content"]
    return resolve(schema, content["application/json"]["schema"])


def success_codes(schema, method, path):
    return sorted(code for code in operation(schema, method, path)["responses"] if code[0] == "2")


class Case1CleanSchemaTests(SignedInAPITestCase):
    def test_generation_has_no_errors_or_warnings(self):
        reset_generator_stats()
        with tempfile.TemporaryDirectory() as folder:
            call_command(
                "spectacular",
                "--fail-on-warn",
                "--validate",
                "--file",
                str(pathlib.Path(folder) / "openapi.yaml"),
                stdout=io.StringIO(),
                stderr=io.StringIO(),
            )


class Slice4EventsSchemaTests(SignedInAPITestCase):
    def test_the_events_operation_and_the_booking_describe_tracking_events(self):
        schema = get_schema(self)
        operation = schema["paths"][EVENTS]["get"]
        self.assertEqual(set(operation["responses"]), {"200", "401", "404"})
        components = schema["components"]["schemas"]
        self.assertEqual(
            set(components["TrackingEvent"]["properties"]),
            {"status", "occurred_at", "location", "note"},
        )
        self.assertIn("events", components["Booking"]["properties"])
        self.assertEqual(set(components["TrackingEventsResponse"]["required"]), {"events"})
        self.assertEqual(
            components["BookingStatusEnum"]["enum"],
            ["booked", "picked_up", "in_transit", "delivered", "cancelled"],
        )
        self.assertEqual(
            components["TrackingEventStatusEnum"]["enum"],
            ["picked_up", "in_transit", "delivered"],
        )


class Case2OperationsTests(SignedInAPITestCase):
    def test_exactly_these_28_operations_and_not_the_schema_endpoint(self):
        paths = get_schema(self)["paths"]
        found = {(m.upper(), p) for p, item in paths.items() for m in METHODS if m in item}
        self.assertEqual(found, EXPECTED_OPERATIONS)
        self.assertEqual(len(found), 28)
        self.assertNotIn(SCHEMA_URL, paths)


class Case3BodiesTests(BookingApiBase):
    def test_the_booking_request(self):
        schema = get_schema(self)
        body = request_body(schema, "POST", BOOK)
        self.assertEqual(
            set(body["properties"]),
            {"shipper_contact", "receiver_contact", "special_instructions"},
        )
        self.assertEqual(set(body["required"]), {"shipper_contact", "receiver_contact"})
        for key in ("shipper_contact", "receiver_contact"):
            contact = resolve(schema, body["properties"][key])
            self.assertEqual(set(contact["required"]), {"name", "phone", "email"})
            self.assertEqual(contact["properties"]["name"]["maxLength"], 100)
        instructions = resolve(schema, body["properties"]["special_instructions"])
        self.assertEqual(instructions["maxLength"], 500)

    def test_the_cancel_request(self):
        body = request_body(get_schema(self), "POST", CANCEL)
        self.assertEqual(set(body["properties"]), {"reason"})
        self.assertEqual(body["required"], ["reason"])
        self.assertEqual(body["properties"]["reason"]["maxLength"], 200)

    def test_the_bill_of_lading_response(self):
        body = response_body(get_schema(self), "GET", BOL, 200)
        self.assertEqual(
            set(body["properties"]),
            {
                "number",
                "booking_date",
                "pickup_date",
                "carrier",
                "shipper",
                "consignee",
                "units",
                "total_weight_lb",
                "accessorials",
                "special_instructions",
            },
        )

    def test_the_labels_response_has_the_keys_build_labels_returns(self):
        schema = get_schema(self)
        quote = create_quotes(case_1_request(), NOW)[1]
        booking = Booking.objects.get(pk=self.book(quote).json()["id"])
        real_keys = set(build_labels(booking.bill_of_lading)[0])
        body = response_body(schema, "GET", LABELS, 200)
        self.assertEqual(set(body["properties"]), {"labels"})
        label = resolve(schema, body["properties"]["labels"]["items"])
        self.assertEqual(set(label["properties"]), real_keys)

    def test_the_price_preview_response(self):
        schema = get_schema(self)
        body = response_body(schema, "POST", PRICE_PREVIEW, 200)
        self.assertEqual(set(body["properties"]), {"note", "prices"})
        price = resolve(schema, body["properties"]["prices"]["items"])
        self.assertEqual(
            set(price["properties"]), {"carrier", "total", "transit_days", "line_items"}
        )

    def test_the_quotes_action_returns_a_list_of_quotes_and_the_post_has_no_body(self):
        schema = get_schema(self)
        for method, status in (("GET", 200), ("POST", 201)):
            body = response_body(schema, method, QUOTES_OF_REQUEST, status)
            self.assertEqual(set(body["properties"]), {"quotes"})
            item = resolve(schema, body["properties"]["quotes"]["items"])
            self.assertEqual(item, schema["components"]["schemas"]["Quote"])
        self.assertNotIn("requestBody", operation(schema, "POST", QUOTES_OF_REQUEST))


class Case4DescriptionMatchesCheckingTests(BookingApiBase):
    def required_booking_body(self, schema):
        """Only what the schema says is required, filled with valid values."""
        body = request_body(schema, "POST", BOOK)
        valid = {
            "shipper_contact": DANA,
            "receiver_contact": MARCUS,
            "special_instructions": INSTRUCTIONS,
        }
        result = {}
        for key in body["required"]:
            if key.endswith("_contact"):
                contact = resolve(schema, body["properties"][key])
                result[key] = {name: valid[key][name] for name in contact["required"]}
            else:
                result[key] = valid[key]
        return result, body

    def test_what_the_schema_requires_is_accepted_and_each_missing_field_is_a_400(self):
        schema = get_schema(self)
        required, body = self.required_booking_body(schema)
        quote = create_quotes(case_1_request(), NOW)[1]
        accepted = self.client.post(f"/api/quotes/{quote.pk}/bookings/", required, format="json")
        self.assertEqual(accepted.status_code, 201, accepted.json())
        other = create_quotes(case_1_request(), NOW)[1]
        url = f"/api/quotes/{other.pk}/bookings/"
        for key in required:
            with self.subTest(removed=key):
                response = self.client.post(
                    url, {k: v for k, v in required.items() if k != key}, format="json"
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn(key, response.json())
        for key in ("shipper_contact", "receiver_contact"):
            for field in required[key]:
                with self.subTest(removed=f"{key}.{field}"):
                    changed = {
                        **required,
                        key: {k: v for k, v in required[key].items() if k != field},
                    }
                    response = self.client.post(url, changed, format="json")
                    self.assertEqual(response.status_code, 400)
                    self.assertIn(field, response.json()[key])

    def test_what_the_schema_requires_for_a_cancel_is_accepted_and_a_missing_reason_is_a_400(self):
        schema = get_schema(self)
        body = request_body(schema, "POST", CANCEL)
        valid = {"reason": "Shipper cancelled"}
        required = {key: valid[key] for key in body["required"]}
        booking_id = self.book(create_quotes(case_1_request(), NOW)[1]).json()["id"]
        for key in required:
            with self.subTest(removed=key):
                response = self.client.post(
                    f"/api/bookings/{booking_id}/cancel/",
                    {k: v for k, v in required.items() if k != key},
                    format="json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertIn(key, response.json())
        self.assertEqual(self.cancel_with(booking_id, required).status_code, 200)

    def cancel_with(self, booking_id, body):
        return self.client.post(f"/api/bookings/{booking_id}/cancel/", body, format="json")

    def test_the_limits_in_the_schema_are_the_constants(self):
        schema = get_schema(self)
        booking = request_body(schema, "POST", BOOK)
        for key in ("shipper_contact", "receiver_contact"):
            contact = resolve(schema, booking["properties"][key])
            self.assertEqual(contact["properties"]["name"]["maxLength"], contacts.NAME_MAX_LENGTH)
        instructions = resolve(schema, booking["properties"]["special_instructions"])
        self.assertEqual(instructions["maxLength"], contacts.INSTRUCTIONS_MAX_LENGTH)
        reason = request_body(schema, "POST", CANCEL)["properties"]["reason"]
        self.assertEqual(reason["maxLength"], contacts.CANCEL_REASON_MAX_LENGTH)

    def test_a_booking_at_each_limit_is_accepted_and_one_over_is_a_400(self):
        name = "x" * contacts.NAME_MAX_LENGTH
        text = "y" * contacts.INSTRUCTIONS_MAX_LENGTH
        quote = create_quotes(case_1_request(), NOW)[1]
        for key in ("shipper", "receiver"):
            over = {**DANA, "name": name + "x"}
            response = self.book(quote, **{key: over})
            self.assertEqual(response.status_code, 400)
            self.assertIn("name", response.json()[f"{key}_contact"])
        response = self.book(quote, instructions=text + "y")
        self.assertEqual(response.status_code, 400)
        self.assertIn("special_instructions", response.json())
        accepted = self.book(
            quote,
            shipper={**DANA, "name": name},
            receiver={**MARCUS, "name": name},
            instructions=text,
        )
        self.assertEqual(accepted.status_code, 201, accepted.json())

    def test_a_cancel_reason_at_the_limit_is_accepted_and_one_over_is_a_400(self):
        reason = "z" * contacts.CANCEL_REASON_MAX_LENGTH
        booking_id = self.book(create_quotes(case_1_request(), NOW)[1]).json()["id"]
        over = self.cancel(booking_id, reason + "z")
        self.assertEqual(over.status_code, 400)
        self.assertIn("reason", over.json())
        self.assertEqual(self.cancel(booking_id, reason).status_code, 200)


class Case5CommittedFileTests(SignedInAPITestCase):
    def test_the_committed_file_equals_a_fresh_schema(self):
        self.assertTrue(
            COMMITTED.exists(),
            "docs/openapi.yaml is missing. Run: "
            "python manage.py spectacular --file docs/openapi.yaml",
        )
        # Line endings are ignored: a Windows checkout may turn the file's LF into CRLF.
        self.assertEqual(
            COMMITTED.read_bytes().replace(b"\r\n", b"\n"),
            generate_to_bytes().replace(b"\r\n", b"\n"),
            "docs/openapi.yaml is out of date. Run: python manage.py spectacular "
            "--file docs/openapi.yaml",
        )


class Case6EndpointTests(SignedInAPITestCase):
    def test_get_serves_an_openapi_3_document(self):
        response = self.client.get(SCHEMA_URL)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response["Content-Type"].startswith("application/vnd.oai.openapi"))
        self.assertTrue(yaml.safe_load(response.content)["openapi"].startswith("3."))

    def test_any_other_method_is_a_405(self):
        for method in (self.client.post, self.client.put, self.client.patch, self.client.delete):
            with self.subTest(method=method.__name__):
                self.assertEqual(method(SCHEMA_URL).status_code, 405)

    def test_the_document_has_the_agreed_title_and_version(self):
        info = get_schema(self)["info"]
        self.assertEqual(info["title"], TITLE)
        self.assertEqual(info["version"], VERSION)


class Case7SuccessCodesTests(BookingApiBase):
    def test_each_operation_returns_the_status_the_schema_declares(self):
        schema = get_schema(self)
        statuses = {}

        def record(method, path, response):
            statuses[(method, path)] = response.status_code

        with mock.patch("quotes.serializers.get_today", return_value=TODAY):
            created = self.client.post("/api/quote-requests/", request_payload(), format="json")
        record("POST", "/api/quote-requests/", created)
        record("GET", "/api/quote-requests/", self.client.get("/api/quote-requests/"))
        request = case_1_request()
        record(
            "GET",
            "/api/quote-requests/{id}/",
            self.client.get(f"/api/quote-requests/{request.pk}/"),
        )
        url = f"/api/quote-requests/{request.pk}/quotes/"
        made = self.client.post(url)
        record("POST", QUOTES_OF_REQUEST, made)
        record("GET", QUOTES_OF_REQUEST, self.client.get(url))
        quote_id = made.json()["quotes"][1]["id"]
        record("GET", "/api/quotes/{id}/", self.client.get(f"/api/quotes/{quote_id}/"))
        booked = self.client.post(
            f"/api/quotes/{quote_id}/bookings/",
            {"shipper_contact": DANA, "receiver_contact": MARCUS},
            format="json",
        )
        record("POST", BOOK, booked)
        booking_id = booked.json()["id"]
        base = f"/api/bookings/{booking_id}/"
        record("GET", "/api/bookings/{id}/", self.client.get(base))
        record("GET", BOOKINGS, self.client.get(BOOKINGS))
        record("GET", BOL, self.client.get(base + "bill-of-lading/"))
        record("GET", LABELS, self.client.get(base + "labels/"))
        record("GET", EVENTS, self.client.get(base + "events/"))
        record("POST", CANCEL, self.cancel(booking_id))
        record(
            "POST",
            "/api/class-preview/",
            self.client.post("/api/class-preview/", preview_input(500, 48, 40, 48), format="json"),
        )
        record("GET", "/api/limits/", self.client.get("/api/limits/"))
        record("GET", "/api/pickup-dates/", self.client.get("/api/pickup-dates/"))
        record(
            "POST",
            PRICE_PREVIEW,
            self.client.post(PRICE_PREVIEW, body_example_1(), format="json"),
        )

        # Slice 15: the six saved-contact operations (the entry is deleted last).
        entry_body = {
            "label": "Dallas warehouse",
            "name": "Dana Cole",
            "phone": "214-555-0101",
            "email": "dana@example.com",
        }
        saved = "/api/saved-contacts/"
        made_entry = self.client.post(saved, entry_body, format="json")
        record("POST", saved, made_entry)
        record("GET", saved, self.client.get(saved))
        one = f"{saved}{made_entry.json()['id']}/"
        item_path = saved + "{id}/"
        record("GET", item_path, self.client.get(one))
        record("PUT", item_path, self.client.put(one, entry_body, format="json"))
        record("PATCH", item_path, self.client.patch(one, {"name": "Dee Cole"}, format="json"))
        record("DELETE", item_path, self.client.delete(one))

        # The four account operations, on a client of their own (not the signed-in one above).
        visitor = APIClient()
        sign_up = {"email": "new@example.com", "password": GOOD_PASSWORD}
        record("POST", REGISTER, visitor.post(REGISTER, sign_up, format="json"))
        record("GET", ME, visitor.get(ME))
        record("POST", LOGOUT, visitor.post(LOGOUT))
        record("POST", LOGIN, visitor.post(LOGIN, sign_up, format="json"))

        # The carrier operation has two success codes (201 and a repeat's 200): see Slice10.
        self.assertEqual(set(statuses), EXPECTED_OPERATIONS - {SIGNED_BY_CARRIER})
        for (method, path), status in statuses.items():
            with self.subTest(operation=f"{method} {path}"):
                self.assertEqual(success_codes(schema, method, path), [str(status)])


class Case8ErrorsTests(BookingApiBase):
    def check(self, schema, method, path, expected, response):
        with self.subTest(operation=f"{method} {path}", status=expected):
            self.assertEqual(response.status_code, expected, response.content)
            declared = operation(schema, method, path)["responses"]
            self.assertIn(str(expected), declared)
            shape = response_body(schema, method, path, expected)
            if expected in (404, 409, 503):
                self.assertIn("detail", response.json())
                self.assertIn("detail", shape["properties"])
            else:
                self.assertEqual(shape["type"], "object")

    def test_each_real_failure_is_declared_for_its_operation(self):
        schema = get_schema(self)
        post, get = (lambda u, b=None: self.client.post(u, b, format="json")), self.client.get
        missing = 9999
        body = {"shipper_contact": DANA, "receiver_contact": MARCUS}
        booked_id = self.book(create_quotes(case_1_request(), NOW)[1]).json()["id"]
        spare = create_quotes(case_1_request(), NOW)[1]

        for method, path, response in [
            ("GET", "/api/quote-requests/{id}/", get(f"/api/quote-requests/{missing}/")),
            ("GET", QUOTES_OF_REQUEST, get(f"/api/quote-requests/{missing}/quotes/")),
            ("POST", QUOTES_OF_REQUEST, post(f"/api/quote-requests/{missing}/quotes/")),
            ("GET", "/api/quotes/{id}/", get(f"/api/quotes/{missing}/")),
            ("POST", BOOK, post(f"/api/quotes/{missing}/bookings/", body)),
            ("GET", "/api/bookings/{id}/", get(f"/api/bookings/{missing}/")),
            ("GET", BOL, get(f"/api/bookings/{missing}/bill-of-lading/")),
            ("GET", LABELS, get(f"/api/bookings/{missing}/labels/")),
            ("POST", CANCEL, post(f"/api/bookings/{missing}/cancel/", {"reason": "x"})),
        ]:
            self.check(schema, method, path, 404, response)

        past = make_request(pickup_date=date(2026, 11, 25))
        for method, path, response in [
            ("POST", "/api/quote-requests/", post("/api/quote-requests/", {})),
            ("POST", QUOTES_OF_REQUEST, post(f"/api/quote-requests/{past.pk}/quotes/")),
            ("POST", BOOK, post(f"/api/quotes/{spare.pk}/bookings/", {})),
            ("POST", CANCEL, post(f"/api/bookings/{booked_id}/cancel/", {})),
            ("POST", "/api/class-preview/", post("/api/class-preview/", {})),
            ("POST", PRICE_PREVIEW, post(PRICE_PREVIEW, {})),
        ]:
            self.check(schema, method, path, 400, response)

        self.assertEqual(self.cancel(booked_id).status_code, 200)
        self.check(schema, "POST", CANCEL, 409, self.cancel(booked_id))
        self.check(schema, "GET", LABELS, 409, get(f"/api/bookings/{booked_id}/labels/"))
        self.now = datetime(2026, 12, 8, 14, 10, tzinfo=UTC)
        self.check(schema, "POST", BOOK, 409, post(f"/api/quotes/{spare.pk}/bookings/", body))
        self.now = NOW

        fresh = make_request()
        with mock.patch.object(TariffVersion, "current", return_value=None):
            self.check(
                schema,
                "POST",
                QUOTES_OF_REQUEST,
                503,
                post(f"/api/quote-requests/{fresh.pk}/quotes/"),
            )
            self.check(schema, "POST", PRICE_PREVIEW, 503, post(PRICE_PREVIEW, body_example_1()))


class Slice8SignInSchemaTests(SignedInAPITestCase):
    """Case 14: the schema describes sign-in, and what it says about 401 is what the API does."""

    def test_the_cookie_sign_in_is_described_as_a_security_scheme(self):
        schemes = get_schema(self)["components"]["securitySchemes"]
        self.assertEqual(schemes["cookieAuth"]["in"], "cookie")

    def test_a_401_is_listed_exactly_where_a_sign_in_is_needed(self):
        paths = get_schema(self)["paths"]
        for method, path in EXPECTED_OPERATIONS:
            listed = "401" in paths[path][method.lower()]["responses"]
            with self.subTest(operation=f"{method} {path}"):
                self.assertEqual(
                    listed,
                    (method, path) not in OPEN_OPERATIONS or (method, path) == SIGNED_BY_CARRIER,
                )

    def test_signed_out_each_listed_401_really_happens_and_the_open_ones_do_not_give_it(self):
        paths = get_schema(self)["paths"]
        visitor = APIClient()
        for method, path in EXPECTED_OPERATIONS:
            url = path.replace("{id}", "1")
            response = getattr(visitor, method.lower())(url, {}, format="json")
            listed = "401" in paths[path][method.lower()]["responses"]
            with self.subTest(operation=f"{method} {path}"):
                self.assertEqual(response.status_code == 401, listed, response.content)

    def test_the_account_request_bodies(self):
        schema = get_schema(self)
        for path in (REGISTER, LOGIN):
            body = request_body(schema, "POST", path)
            self.assertEqual(set(body["required"]), {"email", "password"}, path)
        reply = response_body(schema, "GET", ME, "200")
        self.assertEqual(set(reply["required"]), {"email"})


class Slice9BookingListSchemaTests(SignedInAPITestCase):
    """Case 10: the schema describes the list of bookings, and the live answers match it."""

    def test_the_list_operation_describes_its_status_filter_and_its_answers(self):
        schema = get_schema(self)
        list_operation = operation(schema, "GET", BOOKINGS)
        self.assertEqual(set(list_operation["responses"]), {"200", "400", "401"})
        (status_filter,) = [p for p in list_operation["parameters"] if p["name"] == "status"]
        self.assertEqual(status_filter["in"], "query")
        self.assertIs(status_filter.get("required", False), False)
        values = resolve(schema, status_filter["schema"])["enum"]
        self.assertEqual(
            sorted(values), sorted(["booked", "picked_up", "in_transit", "delivered", "cancelled"])
        )

    def test_the_status_filter_and_the_booking_share_one_list_of_values(self):
        components = get_schema(self)["components"]["schemas"]
        self.assertIn("BookingStatusEnum", components)
        self.assertFalse([name for name in components if name.startswith("StatusDa")])

    def test_the_200_is_a_page_of_booking_summaries(self):
        schema = get_schema(self)
        page = response_body(schema, "GET", BOOKINGS, 200)
        self.assertEqual(set(page["required"]), {"count", "results"})
        row = resolve(schema, page["properties"]["results"]["items"])
        self.assertEqual(
            set(row["properties"]),
            {
                "id",
                "booking_number",
                "status",
                "carrier",
                "confirmation_total",
                "booked_at",
                "quote_request",  # Slice 11
                "pickup_date",
                "origin",
                "destination",
                "items",  # Slice 21
            },
        )
        self.assertEqual(
            set(resolve(schema, row["properties"]["origin"])["properties"]), {"city", "state"}
        )
        item = resolve(schema, row["properties"]["items"]["items"])
        self.assertEqual(set(item["properties"]), {"unit_type", "quantity", "weight_lb"})
        self.assertEqual(
            set(resolve(schema, row["properties"]["carrier"])["properties"]), {"code", "name"}
        )

    def test_a_real_page_and_a_real_400_match_what_the_schema_declares(self):
        schema = get_schema(self)
        page = response_body(schema, "GET", BOOKINGS, 200)
        live = self.client.get(BOOKINGS)
        self.assertEqual(live.status_code, 200)
        self.assertEqual(set(live.json()), set(page["properties"]))
        bad = self.client.get(BOOKINGS, {"status": "lost"})
        self.assertEqual(bad.status_code, 400)
        self.assertIn("400", operation(schema, "GET", BOOKINGS)["responses"])


class Slice10CarrierUpdateSchemaTests(SignedInAPITestCase):
    """Case 12: the schema describes the carrier endpoint, and what it says is what happens."""

    def test_the_operation_has_the_three_headers_no_security_and_its_answers(self):
        schema = get_schema(self)
        op = operation(schema, "POST", CARRIER)
        headers = {p["name"]: p for p in op["parameters"] if p["in"] == "header"}
        self.assertEqual(set(headers), {"X-Carrier", "X-Timestamp", "X-Signature"})
        self.assertTrue(all(p["required"] for p in headers.values()))
        self.assertIn(op.get("security"), (None, [], [{}]))
        self.assertEqual(sorted(op["responses"]), ["200", "201", "400", "401", "404", "409"])

    def test_the_body_and_the_answer(self):
        schema = get_schema(self)
        body = request_body(schema, "POST", CARRIER)
        self.assertEqual(
            set(body["properties"]),
            {"event_id", "booking_number", "status", "occurred_at", "location", "note"},
        )
        self.assertEqual(
            set(body["required"]), {"event_id", "booking_number", "status", "occurred_at"}
        )
        self.assertEqual(body["properties"]["event_id"]["maxLength"], 100)
        self.assertEqual(body["properties"]["location"]["maxLength"], 100)
        self.assertEqual(body["properties"]["note"]["maxLength"], 200)
        for code in (200, 201):
            shape = response_body(schema, "POST", CARRIER, code)
            self.assertEqual(
                set(shape["properties"]), {"booking_number", "event_id", "status", "duplicate"}
            )
