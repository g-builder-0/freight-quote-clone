from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from quotes.booking_service import BookingConflict, record_event
from quotes.models import TRACKING_STATUSES, Booking


class Command(BaseCommand):
    help = (
        "Record that a booking was picked up, is in transit or was delivered. A stand-in for the "
        "carrier's automatic updates. Nothing is saved if the change is not allowed."
    )

    def add_arguments(self, parser):
        parser.add_argument("booking_number", help="For example BK-000001.")
        parser.add_argument(
            "status", help="picked_up, in_transit or delivered (spaces or dashes also work)."
        )
        parser.add_argument("--location", default="", help="Where it happened (at most 100).")
        parser.add_argument("--note", default="", help="Anything to add (at most 200).")

    def handle(self, *args, booking_number, status, location, note, **options):
        number = booking_number.strip().upper()
        booking = next(
            (b for b in Booking.objects.filter(pk=_pk(number)) if b.booking_number == number),
            None,
        )
        if booking is None:
            raise CommandError(f"There is no booking {booking_number}.")
        key = status.strip().lower().replace(" ", "_").replace("-", "_")
        if key not in dict(TRACKING_STATUSES):
            choices = ", ".join(value for value, _ in TRACKING_STATUSES)
            raise CommandError(f"Unknown status {status!r}. Use one of: {choices}.")
        try:
            record_event(
                booking, key, timezone.now(), source="command", location=location, note=note
            )
        except BookingConflict as error:
            raise CommandError(str(error)) from error
        except ValueError as error:
            raise CommandError(str(error)) from error
        self.stdout.write(
            self.style.SUCCESS(f"{booking.booking_number} is now {key.replace('_', ' ')}.")
        )


def _pk(number: str):
    """The id inside BK-000123, or None when the text is not a booking number."""
    prefix, _, digits = number.partition("-")
    return int(digits) if prefix == "BK" and digits.isdigit() else None
