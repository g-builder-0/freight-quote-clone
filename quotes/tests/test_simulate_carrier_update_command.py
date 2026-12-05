"""Slice 10 case 14: the simulate_carrier_update command."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from quotes.carrier_webhooks import verify
from quotes.tests.accounts_helpers import make_user
from quotes.tests.test_booking_list import book

SECRET = "mid-secret-0123456789abcdef0123456789ab"


class Receiver(BaseHTTPRequestHandler):
    """A stand-in server that keeps what it was sent and answers 201."""

    seen: list = []

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        Receiver.seen.append((dict(self.headers), body))
        self.send_response(201)
        self.end_headers()
        self.wfile.write(b'{"ok": true}')

    def log_message(self, *args):
        pass


def run(*args):
    out = StringIO()
    call_command("simulate_carrier_update", *args, stdout=out)
    return out.getvalue()


@override_settings(CARRIER_WEBHOOK_SECRETS={"mid": SECRET})
class SimulateCarrierUpdateTests(TestCase):
    def setUp(self):
        Receiver.seen = []
        self.server = HTTPServer(("127.0.0.1", 0), Receiver)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.url = f"http://127.0.0.1:{self.server.server_port}/api/carrier-updates/"
        self.booking = book(make_user())
        self.number = self.booking.booking_number
        self.carrier = self.booking.quote.carrier_code

    def test_it_sends_a_request_the_endpoint_would_accept(self):
        secrets = {self.carrier: SECRET}
        with override_settings(CARRIER_WEBHOOK_SECRETS=secrets):
            output = run(self.number, "picked up", "--url", self.url, "--location", "Allen, TX")
        self.assertIn("201", output)
        ((headers, body),) = Receiver.seen
        self.assertEqual(headers["X-Carrier"], self.carrier)
        self.assertTrue(verify(SECRET, headers["X-Timestamp"], body, headers["X-Signature"]))
        sent = json.loads(body)
        self.assertEqual(sent["booking_number"], self.number)
        self.assertEqual(sent["status"], "picked_up")
        self.assertEqual(sent["location"], "Allen, TX")
        self.assertTrue(sent["occurred_at"].endswith("Z"))

    def test_the_carrier_defaults_to_the_bookings_own_and_can_be_chosen(self):
        with override_settings(CARRIER_WEBHOOK_SECRETS={self.carrier: SECRET, "fast": "f" * 32}):
            run(self.number, "picked_up", "--url", self.url, "--carrier", "fast")
        self.assertEqual(Receiver.seen[0][0]["X-Carrier"], "fast")

    def test_each_run_gets_a_new_event_id_unless_one_is_given(self):
        with override_settings(CARRIER_WEBHOOK_SECRETS={self.carrier: SECRET}):
            run(self.number, "picked_up", "--url", self.url)
            run(self.number, "picked_up", "--url", self.url)
            run(self.number, "picked_up", "--url", self.url, "--event-id", "mine")
        ids = [json.loads(body)["event_id"] for _, body in Receiver.seen]
        self.assertNotEqual(ids[0], ids[1])
        self.assertEqual(ids[2], "mine")

    def test_it_says_clearly_when_the_booking_status_or_secret_is_wrong(self):
        with self.assertRaisesMessage(CommandError, "There is no booking BK-999999"):
            run("BK-999999", "picked_up", "--url", self.url)
        with self.assertRaisesMessage(CommandError, "Unknown status"):
            run(self.number, "lost", "--url", self.url)
        with override_settings(CARRIER_WEBHOOK_SECRETS={}):
            with self.assertRaisesMessage(CommandError, "CARRIER_WEBHOOK_SECRETS"):
                run(self.number, "picked_up", "--url", self.url)
        self.assertEqual(Receiver.seen, [])

    def test_a_server_that_is_not_running_is_a_plain_error(self):
        with override_settings(CARRIER_WEBHOOK_SECRETS={self.carrier: SECRET}):
            with self.assertRaisesMessage(CommandError, "Could not reach"):
                run(self.number, "picked_up", "--url", "http://127.0.0.1:1/x/")
