"""Slice 10 cases 1 to 11: carriers report progress to a signed, public address."""

import json
from datetime import UTC, datetime, timedelta
from unittest import mock

from django.db import IntegrityError
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from quotes.carrier_webhooks import sign, signed_headers
from quotes.models import BookingStatus, TrackingEvent
from quotes.tests.accounts_helpers import make_user
from quotes.tests.test_booking_list import book

URL = "/api/carrier-updates/"
NOW = datetime(2026, 12, 7, 15, 0, tzinfo=UTC)
SECRETS = {
    "cheap": "cheap-secret-0123456789abcdef0123456789",
    "mid": "mid-secret-0123456789abcdef0123456789ab",
    "fast": "fast-secret-0123456789abcdef0123456789a",
}
NOT_VALID = {"detail": "The signature is not valid."}
TOO_OLD = {"detail": "The request is too old or too new. Check the sender's clock."}
CLOCK = "quotes.views.webhook_now"


def body_for(booking, status="picked_up", **overrides):
    body = {
        "event_id": "E1",
        "booking_number": booking.booking_number,
        "status": status,
        "occurred_at": "2026-12-07T14:55:00Z",
        "location": "Allen, TX",
        "note": "Picked up at the dock",
    }
    body.update(overrides)
    return body


@override_settings(CARRIER_WEBHOOK_SECRETS=SECRETS, CARRIER_WEBHOOK_TOLERANCE_SECONDS=300)
class CarrierUpdateTestCase(APITestCase):
    def setUp(self):
        self.owner = make_user("anne@example.com")
        self.booking = book(self.owner)
        self.carrier = self.booking.quote.carrier_code
        patcher = mock.patch(CLOCK, return_value=NOW)
        patcher.start()
        self.addCleanup(patcher.stop)

    def send(
        self,
        body=None,
        *,
        carrier=None,
        secret=None,
        timestamp=None,
        raw=None,
        client=None,
        headers=None,
    ):
        """POST a signed update. `body` is a dict (or None for a default 'picked up')."""
        carrier = carrier or self.carrier
        if raw is None:
            raw = json.dumps(body if body is not None else body_for(self.booking)).encode()
        stamp = int(NOW.timestamp()) if timestamp is None else timestamp
        sent = signed_headers(carrier, secret or SECRETS.get(carrier, "x"), raw, stamp)
        sent.update(headers or {})
        extra = {f"HTTP_{name.upper().replace('-', '_')}": value for name, value in sent.items()}
        return (client or self.client).generic(
            "POST", URL, raw, content_type="application/json", **extra
        )

    def events(self, booking=None):
        return list((booking or self.booking).events.all())


class AcceptedUpdateTests(CarrierUpdateTestCase):
    def test_case_1_a_signed_update_is_recorded_and_changes_the_status(self):
        response = self.send()
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(
            response.json(),
            {
                "booking_number": self.booking.booking_number,
                "event_id": "E1",
                "status": "picked_up",
                "duplicate": False,
            },
        )
        (event,) = self.events()
        self.assertEqual(event.status, "picked_up")
        self.assertEqual(event.source, "api")
        self.assertEqual(event.occurred_at, datetime(2026, 12, 7, 14, 55, tzinfo=UTC))
        self.assertEqual(event.location, "Allen, TX")
        self.assertEqual(event.note, "Picked up at the dock")
        self.assertEqual(event.external_id, "E1")
        self.assertEqual(event.recorded_at, NOW)
        self.assertIsNone(event.recorded_by)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.PICKED_UP)

    def test_location_and_note_are_optional(self):
        body = body_for(self.booking)
        del body["location"], body["note"]
        self.assertEqual(self.send(body).status_code, 201)
        (event,) = self.events()
        self.assertEqual((event.location, event.note), ("", ""))

    def test_case_9_the_full_journey_shows_to_the_owner_and_in_the_list(self):
        for index, status in enumerate(["picked_up", "in_transit", "delivered"], start=1):
            response = self.send(body_for(self.booking, status, event_id=f"E{index}"))
            self.assertEqual(response.status_code, 201, response.content)
        owner = APIClient()
        owner.force_authenticate(self.owner)
        events = owner.get(f"/api/bookings/{self.booking.pk}/events/").json()["events"]
        self.assertEqual([e["status"] for e in events], ["picked_up", "in_transit", "delivered"])
        for event in events:
            self.assertNotIn("source", event)
            self.assertNotIn("event_id", event)
            self.assertNotIn("external_id", event)
        row = owner.get("/api/bookings/").json()["results"][0]
        self.assertEqual(row["status"], "delivered")

    def test_case_10_no_cookie_and_no_csrf_token_is_needed(self):
        strict = APIClient(enforce_csrf_checks=True)
        self.assertEqual(self.send(client=strict).status_code, 201)

    def test_case_10_a_signed_in_session_changes_nothing(self):
        other = APIClient(enforce_csrf_checks=True)
        other.force_authenticate(make_user("ben@example.com"))
        self.assertEqual(self.send(client=other).status_code, 201)


class SignatureTests(CarrierUpdateTestCase):
    def assert_refused(self, response):
        self.assertEqual(response.status_code, 401, response.content)
        self.assertEqual(response.json(), NOT_VALID)
        self.assertEqual(self.events(), [])
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.BOOKED)

    def test_case_2_a_missing_header_is_refused(self):
        for name in ("X-Carrier", "X-Timestamp", "X-Signature"):
            with self.subTest(missing=name):
                raw = json.dumps(body_for(self.booking)).encode()
                sent = signed_headers(
                    self.carrier, SECRETS[self.carrier], raw, int(NOW.timestamp())
                )
                del sent[name]
                extra = {f"HTTP_{k.upper().replace('-', '_')}": v for k, v in sent.items()}
                response = self.client.generic(
                    "POST", URL, raw, content_type="application/json", **extra
                )
                self.assert_refused(response)

    def test_case_2_an_unknown_carrier_is_refused(self):
        self.assert_refused(self.send(carrier="nobody", secret="whatever"))

    def test_case_2_a_carrier_with_no_secret_is_refused(self):
        with override_settings(CARRIER_WEBHOOK_SECRETS={"cheap": "x" * 32, "fast": "y" * 32}):
            self.assert_refused(self.send(carrier="mid", secret=SECRETS["mid"]))

    def test_case_2_with_no_secrets_at_all_every_request_is_refused(self):
        with override_settings(CARRIER_WEBHOOK_SECRETS={}):
            self.assert_refused(self.send())

    def test_case_2_a_wrong_signature_is_refused(self):
        self.assert_refused(self.send(secret="not-the-secret"))

    def test_case_2_another_carriers_secret_is_refused(self):
        other = next(code for code in SECRETS if code != self.carrier)
        self.assert_refused(self.send(secret=SECRETS[other]))

    def test_case_2_an_edited_body_is_refused(self):
        raw = json.dumps(body_for(self.booking)).encode()
        stamp = int(NOW.timestamp())
        sent = signed_headers(self.carrier, SECRETS[self.carrier], raw, stamp)
        edited = raw.replace(b"picked_up", b"delivered")
        extra = {f"HTTP_{k.upper().replace('-', '_')}": v for k, v in sent.items()}
        response = self.client.generic(
            "POST", URL, edited, content_type="application/json", **extra
        )
        self.assert_refused(response)

    def test_case_2_a_non_numeric_timestamp_is_refused(self):
        self.assert_refused(self.send(headers={"X-Timestamp": "yesterday"}))

    def test_case_3_the_signature_covers_the_timestamp(self):
        raw = json.dumps(body_for(self.booking)).encode()
        good = sign(SECRETS[self.carrier], int(NOW.timestamp()), raw)
        response = self.send(
            raw=raw,
            headers={"X-Signature": good, "X-Timestamp": str(int(NOW.timestamp()) + 1)},
        )
        self.assert_refused(response)

    def test_case_4_a_signed_request_that_is_too_old_or_too_new_is_refused(self):
        for offset in (-301, 301, -3600, 86400):
            with self.subTest(offset=offset):
                response = self.send(timestamp=int(NOW.timestamp()) + offset)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), TOO_OLD)
                self.assertEqual(self.events(), [])

    def test_case_4_exactly_five_minutes_either_way_is_accepted(self):
        for index, offset in enumerate((-300, 300)):
            with self.subTest(offset=offset):
                body = body_for(self.booking, "picked_up" if index == 0 else "in_transit")
                body["event_id"] = f"B{index}"
                response = self.send(body, timestamp=int(NOW.timestamp()) + offset)
                self.assertEqual(response.status_code, 201, response.content)

    def test_case_4_a_stale_request_with_a_wrong_signature_is_still_the_generic_401(self):
        response = self.send(secret="nope", timestamp=int(NOW.timestamp()) - 3600)
        self.assertEqual(response.json(), NOT_VALID)

    def test_case_11_only_post_is_allowed(self):
        for method in (self.client.get, self.client.put, self.client.patch, self.client.delete):
            with self.subTest(method=method.__name__):
                self.assertEqual(method(URL).status_code, 405)


class BodyTests(CarrierUpdateTestCase):
    def assert_bad(self, response, field=None):
        self.assertEqual(response.status_code, 400, response.content)
        if field:
            self.assertIn(field, response.json())
        self.assertEqual(self.events(), [])

    def test_case_5_not_json_is_400(self):
        self.assert_bad(self.send(raw=b"{not json"))

    def test_case_5_json_that_is_not_an_object_is_400(self):
        self.assert_bad(self.send(raw=b"[1, 2]"))

    def test_case_5_each_missing_field_is_named(self):
        for name in ("event_id", "booking_number", "status", "occurred_at"):
            with self.subTest(missing=name):
                body = body_for(self.booking)
                del body[name]
                self.assert_bad(self.send(body), name)

    def test_case_5_text_fields_have_limits(self):
        for name, value in (
            ("event_id", ""),
            ("event_id", "e" * 101),
            ("location", "l" * 101),
            ("note", "n" * 201),
        ):
            with self.subTest(name=name, length=len(value)):
                self.assert_bad(self.send(body_for(self.booking, **{name: value})), name)

    def test_case_5_only_the_three_tracking_statuses_are_accepted(self):
        for status in ("booked", "cancelled", "lost", ""):
            with self.subTest(status=status):
                self.assert_bad(self.send(body_for(self.booking, status)), "status")

    def test_case_5_a_time_without_a_zone_is_refused_with_an_example(self):
        response = self.send(body_for(self.booking, occurred_at="2026-12-07T14:55:00"))
        self.assert_bad(response, "occurred_at")
        self.assertIn("time zone", response.json()["occurred_at"][0])

    def test_case_5_a_time_more_than_five_minutes_ahead_is_refused(self):
        too_far = (NOW + timedelta(minutes=6)).isoformat()
        self.assert_bad(self.send(body_for(self.booking, occurred_at=too_far)), "occurred_at")
        close = (NOW + timedelta(minutes=5)).isoformat()
        self.assertEqual(self.send(body_for(self.booking, occurred_at=close)).status_code, 201)

    def test_case_5_a_time_before_the_booking_was_made_is_refused(self):
        before = (self.booking.booked_at - timedelta(minutes=1)).isoformat()
        self.assert_bad(self.send(body_for(self.booking, occurred_at=before)), "occurred_at")

    def test_case_5_a_time_in_another_zone_is_stored_as_the_same_instant(self):
        body = body_for(self.booking, occurred_at="2026-12-07T08:55:00-06:00")
        self.assertEqual(self.send(body).status_code, 201)
        self.assertEqual(self.events()[0].occurred_at, datetime(2026, 12, 7, 14, 55, tzinfo=UTC))


class BookingLookupTests(CarrierUpdateTestCase):
    def test_case_6_unknown_malformed_and_other_carriers_bookings_are_all_the_same_404(self):
        other_carrier = next(code for code in SECRETS if code != self.carrier)
        answers = []
        for number in ("BK-999999", "nonsense", "BK-0000x1", "BK-99999999999999999999"):
            answers.append(self.send(body_for(self.booking, booking_number=number)))
        answers.append(self.send(carrier=other_carrier, secret=SECRETS[other_carrier]))
        for response in answers:
            self.assertEqual(response.status_code, 404, response.content)
        self.assertEqual(len({response.content for response in answers}), 1)
        self.assertEqual(self.events(), [])


class RepeatAndOrderTests(CarrierUpdateTestCase):
    def test_case_7_a_repeat_is_200_duplicate_and_records_nothing(self):
        self.assertEqual(self.send().status_code, 201)
        again = self.send()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.json()["duplicate"], True)
        self.assertEqual(again.json()["status"], "picked_up")
        self.assertEqual(len(self.events()), 1)

    def test_case_7_a_repeat_is_recognised_before_anything_is_attempted(self):
        self.assertEqual(self.send().status_code, 201)
        with mock.patch(
            "quotes.views.record_event", side_effect=AssertionError("must not be attempted")
        ):
            again = self.send()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.json()["duplicate"], True)

    def test_case_7_the_same_event_id_with_different_content_is_still_a_duplicate(self):
        self.assertEqual(self.send().status_code, 201)
        again = self.send(body_for(self.booking, "in_transit", note="different"))
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.json()["status"], "picked_up")
        self.assertEqual(len(self.events()), 1)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.PICKED_UP)

    def test_case_7_the_same_event_id_on_another_booking_is_recorded(self):
        second = book(self.owner, minutes=5)
        self.assertEqual(self.send().status_code, 201)
        response = self.send(
            body_for(second),
            carrier=second.quote.carrier_code,
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(len(self.events(second)), 1)

    def test_case_7_a_race_that_hits_the_uniqueness_rule_is_answered_as_a_duplicate(self):
        self.assertEqual(self.send().status_code, 201)
        # Pretend the early check missed it, as two simultaneous requests could; the second one
        # then finds its step already taken and the first copy already recorded.
        with mock.patch("quotes.views.existing_event", return_value=None):
            response = self.send()
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["duplicate"], True)
        self.assertEqual(len(self.events()), 1)

    def test_case_8_a_step_that_cannot_be_taken_is_409_and_records_nothing(self):
        response = self.send(body_for(self.booking, "delivered"))
        self.assertEqual(response.status_code, 409, response.content)
        self.assertIn("cannot change to", response.json()["detail"])
        self.assertEqual(self.events(), [])
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.BOOKED)

    def test_case_8_the_event_id_is_not_used_up_by_a_refused_step(self):
        self.assertEqual(self.send(body_for(self.booking, "delivered")).status_code, 409)
        self.assertEqual(self.send(body_for(self.booking, "picked_up")).status_code, 201)

    def test_case_8_nothing_can_follow_delivered(self):
        for index, status in enumerate(["picked_up", "in_transit", "delivered"]):
            self.send(body_for(self.booking, status, event_id=f"E{index}"))
        response = self.send(body_for(self.booking, "in_transit", event_id="late"))
        self.assertEqual(response.status_code, 409)
        self.assertEqual(len(self.events()), 3)

    def test_case_8_a_cancelled_booking_cannot_be_updated(self):
        cancelled = book(self.owner, minutes=9, status=BookingStatus.CANCELLED)
        response = self.send(body_for(cancelled), carrier=cancelled.quote.carrier_code)
        self.assertEqual(response.status_code, 409, response.content)
        self.assertEqual(self.events(cancelled), [])

    def test_the_uniqueness_rule_is_in_the_database(self):
        self.send()
        with self.assertRaises(IntegrityError):
            TrackingEvent.objects.create(
                booking=self.booking,
                status="in_transit",
                occurred_at=NOW,
                recorded_at=NOW,
                source="api",
                external_id="E1",
            )

    def test_events_recorded_by_staff_may_have_no_event_id_as_often_as_needed(self):
        for status in ("picked_up", "in_transit"):
            TrackingEvent.objects.create(
                booking=self.booking,
                status=status,
                occurred_at=NOW,
                recorded_at=NOW,
                source="admin",
            )
        self.assertEqual(len(self.events()), 2)
