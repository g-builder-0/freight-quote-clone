import json
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from quotes.carrier_webhooks import signed_headers
from quotes.models import TRACKING_STATUSES, Booking


class Command(BaseCommand):
    help = (
        "Act as a carrier: sign a tracking update with the carrier's secret and send it to a "
        "running server's /api/carrier-updates/. For demos, as advance_booking stands in for "
        "staff. The carrier's secret must be in CARRIER_WEBHOOK_SECRETS."
    )

    def add_arguments(self, parser):
        parser.add_argument("booking_number", help="For example BK-000001.")
        parser.add_argument("status", help="picked_up, in_transit or delivered.")
        parser.add_argument("--carrier", default="", help="Default: the booking's own carrier.")
        parser.add_argument("--event-id", default="", help="Default: a new unique id.")
        parser.add_argument("--location", default="")
        parser.add_argument("--note", default="")
        parser.add_argument(
            "--url", default="http://127.0.0.1:8000/api/carrier-updates/", help="The endpoint."
        )

    def handle(self, *args, booking_number, status, carrier, event_id, location, note, url, **_):
        number = booking_number.strip().upper()
        booking = next(
            (b for b in Booking.objects.select_related("quote") if b.booking_number == number),
            None,
        )
        if booking is None:
            raise CommandError(f"There is no booking {booking_number}.")
        key = status.strip().lower().replace(" ", "_").replace("-", "_")
        if key not in dict(TRACKING_STATUSES):
            choices = ", ".join(value for value, _ in TRACKING_STATUSES)
            raise CommandError(f"Unknown status {status!r}. Use one of: {choices}.")
        carrier = carrier or booking.quote.carrier_code
        secret = settings.CARRIER_WEBHOOK_SECRETS.get(carrier)
        if not secret:
            raise CommandError(
                f"No secret for carrier {carrier!r}. Put {carrier}=<a long random secret> in "
                "CARRIER_WEBHOOK_SECRETS (in .env) and restart the server."
            )
        now = datetime.now(UTC)
        body = json.dumps(
            {
                "event_id": event_id or f"sim-{time.time_ns()}",
                "booking_number": number,
                "status": key,
                "occurred_at": now.isoformat().replace("+00:00", "Z"),
                "location": location,
                "note": note,
            }
        ).encode()
        headers = signed_headers(carrier, secret, body, int(now.timestamp()))
        request = urllib.request.Request(
            url, data=body, headers={"Content-Type": "application/json", **headers}
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                code, text = response.status, response.read().decode()
        except urllib.error.HTTPError as error:
            code, text = error.code, error.read().decode()
        except urllib.error.URLError as error:
            raise CommandError(f"Could not reach {url}: {error.reason}") from error
        self.stdout.write(f"{code} {text}")
