from datetime import date, timedelta
from decimal import ROUND_HALF_UP

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from . import pickup
from .models import (
    TRACKING_STATUSES,
    Booking,
    HandlingUnit,
    Quote,
    QuotedUnit,
    QuoteLineItem,
    QuoteRequest,
    TrackingEvent,
)


def get_today() -> date:
    """Today's date in the project time zone (America/Chicago).

    Kept as a small function so API tests can replace it with a fixed date.
    """
    return timezone.localdate()


def get_now():
    """The current time. Kept as a small function so API tests can replace it with a fixed time."""
    return timezone.now()


class HandlingUnitSerializer(serializers.ModelSerializer):
    # Computed on every read from the saved weight and dimensions (never stored). Density goes
    # out as a JSON string rounded to 2 decimals, for example "9.60". It is rounded only for
    # display: the class below is chosen from the unrounded density.
    density = serializers.DecimalField(
        max_digits=12, decimal_places=2, rounding=ROUND_HALF_UP, read_only=True
    )
    suggested_class = serializers.CharField(read_only=True)

    class Meta:
        model = HandlingUnit
        fields = [
            "id",
            "unit_type",
            "quantity",
            "length_in",
            "width_in",
            "height_in",
            "weight_lb",
            "stackable",
            "commodity_description",
            "nmfc_code",
            "freight_class",
            "density",
            "suggested_class",
        ]
        read_only_fields = ["id"]


class ClassPreviewSerializer(serializers.ModelSerializer):
    """Input for `POST /api/class-preview/`: one unit's weight and dimensions (Slice 5).

    The fields come from `HandlingUnit`, so the whole-number rule, the minimum of 1 and the size
    and weight limits are the same ones the quote request enforces, and all four are required.
    """

    class Meta:
        model = HandlingUnit
        fields = ["weight_lb", "length_in", "width_in", "height_in"]


class ClassPreviewResultSerializer(HandlingUnitSerializer):
    """Output for `POST /api/class-preview/`: reuses the density and class fields above, so the
    2-decimal rounding is the existing rule and not a copy."""

    class Meta(HandlingUnitSerializer.Meta):
        fields = ["density", "suggested_class"]
        read_only_fields = fields


class QuoteRequestSerializer(serializers.ModelSerializer):
    # allow_empty=False enforces "a quote request must have at least one handling unit".
    handling_units = HandlingUnitSerializer(many=True, allow_empty=False)

    class Meta:
        model = QuoteRequest
        fields = [
            "id",
            "origin_street",
            "origin_city",
            "origin_state",
            "origin_postal_code",
            "origin_location_type",
            "destination_street",
            "destination_city",
            "destination_state",
            "destination_postal_code",
            "destination_location_type",
            "pickup_date",
            "liftgate_requested",
            "appointment_requested",
            "created_at",
            "handling_units",
        ]
        read_only_fields = ["id", "created_at"]

    def validate_pickup_date(self, value: date) -> date:
        try:
            pickup.validate_pickup_date(value, get_today())
        except pickup.PickupDateError as error:
            raise serializers.ValidationError(str(error)) from error
        return value

    @transaction.atomic
    def create(self, validated_data):
        units = validated_data.pop("handling_units")
        quote_request = QuoteRequest.objects.create(**validated_data)
        HandlingUnit.objects.bulk_create(
            [HandlingUnit(quote_request=quote_request, **unit) for unit in units]
        )
        return quote_request


class QuoteLineItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuoteLineItem
        fields = ["kind", "description", "source", "reason", "amount"]


class QuotedUnitSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuotedUnit
        fields = ["handling_unit", "freight_class"]


PRICE_PREVIEW_NOTE = "Estimate only. Your final price is set when you request quotes."


class PricePreviewUnitSerializer(serializers.ModelSerializer):
    """One unit in `POST /api/price-preview/`: only the fields that change the price (Slice 5).

    Built from `HandlingUnit`, so the limits, the whole-number rule and the freight class choices
    are the quote request's own. The class may be left blank; the suggested class prices the unit.
    """

    class Meta:
        model = HandlingUnit
        fields = [
            "quantity",
            "length_in",
            "width_in",
            "height_in",
            "weight_lb",
            "freight_class",
        ]


class PricePreviewSerializer(serializers.ModelSerializer):
    """Input for `POST /api/price-preview/`: the quote request fields that change the price.

    Addresses, the pickup date and the unit details that never change a price are not asked for.
    Built from `QuoteRequest`, so the ZIP check and the location type choices are the same ones
    the quote request enforces.
    """

    handling_units = PricePreviewUnitSerializer(many=True, allow_empty=False)

    class Meta:
        model = QuoteRequest
        fields = [
            "origin_postal_code",
            "origin_location_type",
            "destination_postal_code",
            "destination_location_type",
            "liftgate_requested",
            "appointment_requested",
            "handling_units",
        ]


class PricePreviewPriceSerializer(serializers.Serializer):
    """One carrier's price in the preview response; takes a `services.CarrierPrice`."""

    carrier = serializers.SerializerMethodField()
    total = serializers.DecimalField(max_digits=10, decimal_places=2, source="price.price")
    transit_days = serializers.IntegerField(source="price.transit_days")
    line_items = QuoteLineItemSerializer(many=True, source="price.line_items")

    def get_carrier(self, carrier_price) -> dict:
        return {"code": carrier_price.tariff.code, "name": carrier_price.tariff.name}


class QuoteSerializer(serializers.ModelSerializer):
    """A stored quote. Everything except `bookable` and `not_bookable_reason` is read straight from
    the saved row. Those two are computed on every read by `Quote.check_bookable` and never stored:
    they let the front end disable the Book button and say why. The booking endpoint (Slice 3)
    calls the same check and is the real enforcement.
    """

    carrier = serializers.SerializerMethodField()
    line_items = QuoteLineItemSerializer(many=True, read_only=True)
    unit_classes = QuotedUnitSerializer(source="quoted_units", many=True, read_only=True)
    bookable = serializers.SerializerMethodField()
    not_bookable_reason = serializers.SerializerMethodField()

    class Meta:
        model = Quote
        fields = [
            "id",
            "quote_request",
            "carrier",
            "total",
            "line_items",
            "transit_days",
            "estimated_delivery_date",
            "created_at",
            "expires_at",
            "class_table_version",
            "rate_table_version",
            "unit_classes",
            "bookable",
            "not_bookable_reason",
        ]
        read_only_fields = fields

    def get_carrier(self, quote: Quote) -> dict:
        return {"code": quote.carrier_code, "name": quote.carrier_name}

    def _check(self, quote: Quote):
        # One check per quote per read: the two fields below share it.
        checks = self.__dict__.setdefault("_checks", {})
        if quote.pk not in checks:
            checks[quote.pk] = quote.check_bookable(get_now())
        return checks[quote.pk]

    def get_bookable(self, quote: Quote) -> bool:
        return self._check(quote).bookable

    def get_not_bookable_reason(self, quote: Quote) -> str:
        return self._check(quote).reason


class TrackingEventSerializer(serializers.ModelSerializer):
    """One tracking event as the API shows it. How it was recorded (source, who, when) stays
    internal, because it identifies staff."""

    class Meta:
        model = TrackingEvent
        fields = ["status", "occurred_at", "location", "note"]
        read_only_fields = fields


class BookingCarrierSerializer(serializers.Serializer):
    """The carrier on a booking row: its code and display name."""

    code = serializers.CharField()
    name = serializers.CharField()


class BookingPlaceSerializer(serializers.Serializer):
    """One end of a booking's route on a list row: city and two-letter state."""

    city = serializers.CharField()
    state = serializers.CharField()


class BookingItemSerializer(serializers.Serializer):
    """One handling unit on a list row (Slice 21): enough to write "1 pallet, 1000 lb"."""

    unit_type = serializers.CharField()
    quantity = serializers.IntegerField()
    weight_lb = serializers.IntegerField(help_text="The weight of one unit.")


class BookingSummarySerializer(serializers.ModelSerializer):
    """One row of the shipper's list of bookings (Slice 9): what a row shows and nothing private.

    The contacts, the events and the bill of lading stay on the single-booking endpoints. The
    route and pickup date come from the quote's request, so the view loads that with the booking.
    """

    booking_number = serializers.CharField(read_only=True)
    carrier = serializers.SerializerMethodField()
    confirmation_total = serializers.DecimalField(
        source="quote.total", max_digits=10, decimal_places=2, read_only=True
    )
    quote_request = serializers.IntegerField(
        source="quote.quote_request_id",
        read_only=True,
        help_text="The id of the quote request this booking came from (for 'Book again').",
    )
    pickup_date = serializers.DateField(source="quote.quote_request.pickup_date", read_only=True)
    origin = serializers.SerializerMethodField()
    destination = serializers.SerializerMethodField()
    items = BookingItemSerializer(
        source="quote.quote_request.handling_units", many=True, read_only=True
    )

    class Meta:
        model = Booking
        fields = [
            "id",
            "booking_number",
            "status",
            "carrier",
            "confirmation_total",
            "booked_at",
            "quote_request",
            "pickup_date",
            "origin",
            "destination",
            "items",
        ]
        read_only_fields = fields

    @extend_schema_field(BookingCarrierSerializer)
    def get_carrier(self, booking: Booking) -> dict:
        return {"code": booking.quote.carrier_code, "name": booking.quote.carrier_name}

    @extend_schema_field(BookingPlaceSerializer)
    def get_origin(self, booking: Booking) -> dict:
        request = booking.quote.quote_request
        return {"city": request.origin_city, "state": request.origin_state}

    @extend_schema_field(BookingPlaceSerializer)
    def get_destination(self, booking: Booking) -> dict:
        request = booking.quote.quote_request
        return {"city": request.destination_city, "state": request.destination_state}


class BookingSerializer(serializers.ModelSerializer):
    """A stored booking, read-only. `confirmation_total` is the quote's price, read from the quote;
    the bill of lading itself is served by its own endpoint and never shows a price."""

    booking_number = serializers.CharField(read_only=True)
    quote = serializers.IntegerField(source="quote_id", read_only=True)
    carrier = serializers.SerializerMethodField()
    confirmation_total = serializers.DecimalField(
        source="quote.total", max_digits=10, decimal_places=2, read_only=True
    )
    shipper_contact = serializers.SerializerMethodField()
    receiver_contact = serializers.SerializerMethodField()
    events = TrackingEventSerializer(many=True, read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "booking_number",
            "status",
            "quote",
            "carrier",
            "confirmation_total",
            "booked_at",
            "shipper_contact",
            "receiver_contact",
            "special_instructions",
            "cancelled_at",
            "cancel_reason",
            "events",
        ]
        read_only_fields = fields

    def get_carrier(self, booking: Booking) -> dict:
        return {"code": booking.quote.carrier_code, "name": booking.quote.carrier_name}

    def get_shipper_contact(self, booking: Booking) -> dict:
        return {
            "name": booking.shipper_name,
            "phone": booking.shipper_phone,
            "email": booking.shipper_email,
        }

    def get_receiver_contact(self, booking: Booking) -> dict:
        return {
            "name": booking.receiver_name,
            "phone": booking.receiver_phone,
            "email": booking.receiver_email,
        }


class ZonedDateTimeField(serializers.DateTimeField):
    """A date and time that must say its time zone (a time without one is ambiguous in freight,
    where the two ends of a shipment are often in different zones)."""

    default_error_messages = {
        "no_zone": "Include a time zone, for example 2026-12-05T14:30:00Z.",
    }

    def enforce_timezone(self, value):
        if timezone.is_naive(value):
            self.fail("no_zone")
        return value


class CarrierUpdateSerializer(serializers.Serializer):
    """The body of `POST /api/carrier-updates/`: one progress update from a carrier."""

    event_id = serializers.CharField(
        max_length=100, help_text="The carrier's own id for this update. A repeat is ignored."
    )
    booking_number = serializers.CharField(help_text="Our booking number, for example BK-000123.")
    status = serializers.ChoiceField(choices=TRACKING_STATUSES)
    occurred_at = ZonedDateTimeField(help_text="When it happened, with a time zone.")
    location = serializers.CharField(max_length=100, required=False, allow_blank=True)
    note = serializers.CharField(max_length=200, required=False, allow_blank=True)

    def validate_occurred_at(self, value):
        limit = self.context["now"] + timedelta(minutes=5)
        if value > limit:
            raise serializers.ValidationError("The time cannot be in the future.")
        return value


class CarrierUpdateResultSerializer(serializers.Serializer):
    """The answer to an accepted (201) or repeated (200) carrier update."""

    booking_number = serializers.CharField()
    event_id = serializers.CharField()
    status = serializers.ChoiceField(choices=TRACKING_STATUSES)
    duplicate = serializers.BooleanField(
        help_text="True when this event_id was already recorded; nothing new was recorded."
    )
