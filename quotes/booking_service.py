"""Booking a quote and cancelling a booking (Slice 3).

`book_quote` takes a lock on the request, asks `Quote.check_bookable` (which knows the booking
rules and their order), then saves the booking and its bill of lading in one transaction: either
both are saved or neither is. The caller passes the current time in, so nothing here reads the
real clock. Contacts arrive already cleaned (see contacts.py).
"""

from django.db import IntegrityError, transaction
from django.utils import timezone

from . import booking_status
from .bill_of_lading import Party, UnitLine, booking_number_for, build_bill_of_lading
from .contacts import Contact
from .models import (
    ALREADY_BOOKED,
    TRACKING_STATUSES,
    Booking,
    BookingStatus,
    Quote,
    QuoteRequest,
    TrackingEvent,
)

ALREADY_CANCELLED = "This booking is already cancelled."


class BookingConflict(Exception):
    """The stored state blocks the request. The message is the reason shown to the client (409)."""


def _party(contact: Contact, request: QuoteRequest, side: str) -> Party:
    return Party(
        contact=contact,
        street=getattr(request, f"{side}_street"),
        city=getattr(request, f"{side}_city"),
        state=getattr(request, f"{side}_state"),
        postal_code=getattr(request, f"{side}_postal_code"),
        location_type=getattr(request, f"{side}_location_type"),
    )


def _unit_lines(quote: Quote) -> list[UnitLine]:
    """The request's handling units, in order, each with the class that priced it on the quote."""
    classes = {qu.handling_unit_id: qu.freight_class for qu in quote.quoted_units.all()}
    return [
        UnitLine(
            unit_type=unit.unit_type,
            quantity=unit.quantity,
            weight_lb=unit.weight_lb,
            length_in=unit.length_in,
            width_in=unit.width_in,
            height_in=unit.height_in,
            freight_class=classes[unit.pk],
            commodity_description=unit.commodity_description,
            nmfc_code=unit.nmfc_code,
            stackable=unit.stackable,
        )
        for unit in quote.quote_request.handling_units.all()
    ]


@transaction.atomic
def book_quote(
    quote: Quote, shipper: Contact, receiver: Contact, special_instructions: str, now
) -> Booking:
    """Book `quote` and return the booking, with its bill of lading stored.

    Raises `BookingConflict` (saving nothing) with the reason `check_bookable(now)` gives: the quote
    already has a booking (even a cancelled one), another quote of the same request has an active
    booking, or one of the four older reasons.
    """
    # Lock the request row so two bookings of one request cannot both pass the checks below.
    # (SQLite ignores the lock; it serialises writers anyway. PostgreSQL honours it.)
    request = QuoteRequest.objects.select_for_update().get(pk=quote.quote_request_id)

    check = quote.check_bookable(now)
    if not check.bookable:
        raise BookingConflict(check.reason)

    try:
        with transaction.atomic():
            booking = Booking.objects.create(
                quote=quote,
                booked_at=now,
                shipper_name=shipper.name,
                shipper_phone=shipper.phone,
                shipper_email=shipper.email,
                receiver_name=receiver.name,
                receiver_phone=receiver.phone,
                receiver_email=receiver.email,
                special_instructions=special_instructions,
            )
    except IntegrityError:
        # Another request booked this quote between our check and our insert.
        raise BookingConflict(ALREADY_BOOKED) from None

    booking.attach_bill_of_lading(
        build_bill_of_lading(
            booking_number=booking_number_for(booking.pk),
            booking_date=timezone.localtime(now).date(),
            pickup_date=request.pickup_date,
            carrier_code=quote.carrier_code,
            carrier_name=quote.carrier_name,
            shipper=_party(shipper, request, "origin"),
            consignee=_party(receiver, request, "destination"),
            units=_unit_lines(quote),
            liftgate_requested=request.liftgate_requested,
            appointment_requested=request.appointment_requested,
            special_instructions=special_instructions,
        )
    )
    return booking


@transaction.atomic
def _label(status: str) -> str:
    """A status in the words of a message: "picked_up" becomes "picked up"."""
    return status.replace("_", " ")


def check_change(current: str, new: str) -> None:
    """Raise `BookingConflict` with the reason unless a booking may go from `current` to `new`."""
    if not booking_status.can_transition(current, new):
        raise BookingConflict(
            f"A booking that is {_label(current)} cannot change to {_label(new)}."
        )


def cancel_booking(booking: Booking, reason: str, now) -> Booking:
    """Cancel `booking` if its status allows it; raise `BookingConflict` if not."""
    # Re-read under a lock so a concurrent cancel is seen.
    current = Booking.objects.select_for_update().get(pk=booking.pk)
    if not booking_status.can_transition(current.status, BookingStatus.CANCELLED):
        if current.status == BookingStatus.CANCELLED:
            raise BookingConflict(ALREADY_CANCELLED)
        raise BookingConflict(f"A booking that is {_label(current.status)} cannot be cancelled.")
    current.mark_cancelled(reason, now)
    return current


def record_event(
    booking: Booking,
    new_status: str,
    now,
    *,
    source: str,
    occurred_at=None,
    location: str = "",
    note: str = "",
    recorded_by=None,
    external_id: str = "",
) -> TrackingEvent:
    """Record that `booking` reached `new_status` and change its status, in one transaction.

    Every way of recording an event (the admin screen, the advance_booking command, and the
    carrier endpoint) calls this one function, so the rules live in one place. Raises ValueError
    for a status that is not a tracking status or text that is too long (a caller mistake), and
    `BookingConflict` when the booking's current status does not allow the change.
    """
    if new_status not in dict(TRACKING_STATUSES):
        raise ValueError(f"{new_status!r} is not a tracking status.")
    for name, text, limit in (("location", location, 100), ("note", note, 200)):
        if len(text) > limit:
            raise ValueError(f"The {name} can be at most {limit} characters.")
    with transaction.atomic():
        current = Booking.objects.select_for_update().get(pk=booking.pk)
        check_change(current.status, new_status)
        event = TrackingEvent.objects.create(
            booking=current,
            status=new_status,
            occurred_at=occurred_at or now,
            location=location,
            note=note,
            recorded_at=now,
            source=source,
            recorded_by=recorded_by,
            external_id=external_id,
        )
        current.mark_status(new_status)
    booking.status = new_status
    return event
