"""Serializers that exist only to describe the API in the OpenAPI schema (Slice 5).

None of these is used to check a request or to build a response. The views check bodies by hand
(`quotes/contacts.py`) and build their own responses. These classes only tell the schema
generator what those bodies look like, so the typed front end sees the real shapes. The maximum
lengths are read from the constants the checking uses, so the schema cannot disagree with the
rules. Tests compare the schema with the real API (`quotes/tests/test_openapi_schema.py`).
"""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse
from rest_framework import serializers

from . import contacts
from .serializers import PricePreviewPriceSerializer, QuoteSerializer, TrackingEventSerializer


class ContactBodySerializer(serializers.Serializer):
    """One contact in a booking request. All three fields are required; values are trimmed."""

    name = serializers.CharField(max_length=contacts.NAME_MAX_LENGTH)
    phone = serializers.CharField(help_text="A 10-digit US phone number, for example 972-555-0142.")
    email = serializers.EmailField()


class BookingBodySerializer(serializers.Serializer):
    """The body of `POST /api/quotes/{id}/bookings/`."""

    shipper_contact = ContactBodySerializer()
    receiver_contact = ContactBodySerializer()
    special_instructions = serializers.CharField(
        required=False, allow_blank=True, max_length=contacts.INSTRUCTIONS_MAX_LENGTH
    )


class CancelBodySerializer(serializers.Serializer):
    """The body of `POST /api/bookings/{id}/cancel/`."""

    reason = serializers.CharField(max_length=contacts.CANCEL_REASON_MAX_LENGTH)


class BillOfLadingCarrierSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()


class BillOfLadingPartySerializer(serializers.Serializer):
    """The shipper or the consignee: the contact plus the address copied from the quote request."""

    name = serializers.CharField()
    phone = serializers.CharField()
    email = serializers.CharField()
    street = serializers.CharField()
    city = serializers.CharField()
    state = serializers.CharField()
    postal_code = serializers.CharField()
    location_type = serializers.CharField()


class BillOfLadingUnitSerializer(serializers.Serializer):
    """One handling-unit line. Weight and dimensions are for one unit."""

    unit_type = serializers.CharField()
    quantity = serializers.IntegerField()
    weight_lb = serializers.IntegerField()
    length_in = serializers.IntegerField()
    width_in = serializers.IntegerField()
    height_in = serializers.IntegerField()
    freight_class = serializers.CharField()
    commodity_description = serializers.CharField()
    nmfc_code = serializers.CharField()
    stackable = serializers.BooleanField()


class BillOfLadingSerializer(serializers.Serializer):
    """The bill of lading stored with a booking. It shows no price and no fees."""

    number = serializers.CharField()
    booking_date = serializers.DateField()
    pickup_date = serializers.DateField()
    carrier = BillOfLadingCarrierSerializer()
    shipper = BillOfLadingPartySerializer()
    consignee = BillOfLadingPartySerializer()
    units = BillOfLadingUnitSerializer(many=True)
    total_weight_lb = serializers.IntegerField()
    accessorials = serializers.ListField(child=serializers.CharField())
    special_instructions = serializers.CharField()


class LabelSerializer(serializers.Serializer):
    """One pallet label (one per physical unit), built from the stored bill of lading."""

    booking_number = serializers.CharField()
    unit_number = serializers.IntegerField()
    total_units = serializers.IntegerField()
    barcode = serializers.CharField()
    unit_type = serializers.CharField()
    weight_lb = serializers.IntegerField()
    freight_class = serializers.CharField()
    commodity_description = serializers.CharField()
    shipper_name = serializers.CharField()
    shipper_city = serializers.CharField()
    shipper_state = serializers.CharField()
    consignee_name = serializers.CharField()
    consignee_city = serializers.CharField()
    consignee_state = serializers.CharField()
    destination_postal_code = serializers.CharField()
    carrier_name = serializers.CharField()
    pickup_date = serializers.DateField()


class LabelsResponseSerializer(serializers.Serializer):
    labels = LabelSerializer(many=True)


class TrackingEventsResponseSerializer(serializers.Serializer):
    """The tracking events of a booking, oldest first."""

    events = TrackingEventSerializer(many=True)


class QuotesResponseSerializer(serializers.Serializer):
    """The quotes of a quote request, in the order the API returns them."""

    quotes = QuoteSerializer(many=True)


class PricePreviewResultSerializer(serializers.Serializer):
    """The response of `POST /api/price-preview/`: a note and one price per carrier."""

    note = serializers.CharField()
    prices = PricePreviewPriceSerializer(many=True)


class RangeSerializer(serializers.Serializer):
    min = serializers.IntegerField()
    max = serializers.IntegerField()


class UnitLimitsSerializer(serializers.Serializer):
    weight_lb = RangeSerializer()
    length_in = RangeSerializer()
    width_in = RangeSerializer()
    height_in = RangeSerializer()


class TextLimitsSerializer(serializers.Serializer):
    special_instructions_max = serializers.IntegerField()
    cancel_reason_max = serializers.IntegerField()


class LimitsSerializer(serializers.Serializer):
    """The response of `GET /api/limits/`."""

    unit = UnitLimitsSerializer()
    text = TextLimitsSerializer()


class PickupDatesSerializer(serializers.Serializer):
    """The response of `GET /api/pickup-dates/`: the next pickup dates the quote rules accept."""

    dates = serializers.ListField(child=serializers.DateField())


class ErrorDetailSerializer(serializers.Serializer):
    """The body of a 404, 409 or 503 response."""

    detail = serializers.CharField()


NOT_FOUND = OpenApiResponse(ErrorDetailSerializer, description="No such record.")
CONFLICT = OpenApiResponse(
    ErrorDetailSerializer, description="The record's state does not allow this."
)
NO_TARIFF = OpenApiResponse(
    ErrorDetailSerializer, description="There is no current tariff version."
)
UNAUTHORIZED_SIGNATURE = OpenApiResponse(
    ErrorDetailSerializer,
    description=(
        "The signature is not valid (a missing header, an unknown carrier, a wrong signature), "
        "or the timestamp is more than 5 minutes from our clock."
    ),
)
BAD_REQUEST = OpenApiResponse(
    OpenApiTypes.OBJECT,
    description=(
        "A problem with the request. An object keyed by field name; each value is a list of "
        "messages, or for a contact an object keyed by the contact's field names. A problem "
        "with the whole body is under `non_field_errors`."
    ),
)
