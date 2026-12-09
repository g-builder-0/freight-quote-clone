import json

from django.conf import settings
from django.db import IntegrityError
from django.db.models import Exists, OuterRef
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import contacts, models, pickup, serializers
from .bill_of_lading import build_labels
from .booking_filters import apply_filters, read_filters
from .booking_service import BookingConflict, book_quote, cancel_booking, record_event
from .carrier_webhooks import verify
from .models import (
    Booking,
    BookingStatus,
    HandlingUnit,
    Quote,
    QuoteRequest,
    TrackingEvent,
)
from .pickup import PickupDateError
from .schema_serializers import (
    BAD_REQUEST,
    CONFLICT,
    NO_TARIFF,
    NOT_FOUND,
    UNAUTHORIZED_SIGNATURE,
    BillOfLadingSerializer,
    BookingBodySerializer,
    CancelBodySerializer,
    LabelsResponseSerializer,
    LimitsSerializer,
    PickupDatesSerializer,
    PricePreviewResultSerializer,
    QuotesResponseSerializer,
    TrackingEventsResponseSerializer,
)
from .serializers import (
    BookingSerializer,
    BookingSummarySerializer,
    CarrierUpdateResultSerializer,
    CarrierUpdateSerializer,
    ClassPreviewResultSerializer,
    ClassPreviewSerializer,
    PricePreviewPriceSerializer,
    PricePreviewSerializer,
    QuoteRequestSerializer,
    QuoteSerializer,
    TrackingEventSerializer,
)
from .services import (
    NoTariffError,
    create_quotes,
    current_tariff_version,
    price_with_every_carrier,
    unit_classes,
)
from .throttling import RETRY_AFTER, TOO_MANY_REQUESTS, PreviewThrottle, QuotesWriteThrottle


def quote_queryset():
    """Quotes with their lines, and the two booking facts `Quote.check_bookable` needs, loaded in
    the same query so a list of quotes does not ask the database about each quote's bookings."""
    return (
        Quote.objects.select_related("quote_request", "tariff_version")
        .prefetch_related("line_items", "quoted_units")
        .annotate(
            known_has_booking=Exists(Booking.objects.filter(quote_id=OuterRef("pk"))),
            known_request_has_active_booking=Exists(
                Booking.objects.filter(
                    quote__quote_request_id=OuterRef("quote_request_id"),
                    status=BookingStatus.BOOKED,
                )
            ),
        )
    )


@extend_schema_view(
    create=extend_schema(
        parameters=[RETRY_AFTER],
        responses={201: QuoteRequestSerializer, 400: BAD_REQUEST, 429: TOO_MANY_REQUESTS},
    ),
    retrieve=extend_schema(responses={200: QuoteRequestSerializer, 404: NOT_FOUND}),
)
class QuoteRequestViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """Create, retrieve and list quote requests; create and list the quotes for one request.

    The list is paginated (page size set in settings) and ordered newest first by the model.
    """

    queryset = QuoteRequest.objects.prefetch_related("handling_units")
    serializer_class = QuoteRequestSerializer
    throttle_classes = [QuotesWriteThrottle]  # POSTs only (Slice 16)

    def get_queryset(self):
        # Only the signed-in shipper's own requests; anyone else's is a 404 (Slice 8).
        return super().get_queryset().filter(owner=self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @extend_schema(methods=["GET"], responses={200: QuotesResponseSerializer, 404: NOT_FOUND})
    @extend_schema(
        methods=["POST"],
        request=None,
        parameters=[RETRY_AFTER],
        responses={
            201: QuotesResponseSerializer,
            400: BAD_REQUEST,
            404: NOT_FOUND,
            429: TOO_MANY_REQUESTS,
            503: NO_TARIFF,
        },
    )
    @action(detail=True, methods=["get", "post"], url_path="quotes")
    def quotes(self, request, pk=None):
        """POST: create one quote per carrier for this request, all in one transaction.

        GET: every quote ever made for this request, newest first (expired ones included).
        Both return {"quotes": [...]}. POST needs no body.
        """
        quote_request = self.get_object()  # 404 for an unknown request
        if request.method == "POST":
            try:
                created = create_quotes(quote_request, serializers.get_now())
            except PickupDateError as error:
                return Response({"pickup_date": [str(error)]}, status=status.HTTP_400_BAD_REQUEST)
            except NoTariffError as error:
                return Response({"detail": str(error)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            # Carrier order (cheap and slow, mid, fast and pricey) is the order they were created.
            quotes = quote_queryset().filter(pk__in=[q.pk for q in created]).order_by("id")
            return Response(
                {"quotes": QuoteSerializer(quotes, many=True).data}, status=status.HTTP_201_CREATED
            )
        # Newest call first; within one call the carrier order (ids ascend with creation).
        quotes = quote_queryset().filter(quote_request=quote_request).order_by("-created_at", "id")
        return Response({"quotes": QuoteSerializer(quotes, many=True).data})


@extend_schema_view(
    retrieve=extend_schema(responses={200: QuoteSerializer, 404: NOT_FOUND}),
)
class QuoteViewSet(mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Retrieve one quote with its line items. Quotes cannot be updated or deleted (405)."""

    queryset = quote_queryset()
    serializer_class = QuoteSerializer

    def get_queryset(self):
        return super().get_queryset().filter(quote_request__owner=self.request.user)

    @extend_schema(
        request=BookingBodySerializer,
        responses={201: BookingSerializer, 400: BAD_REQUEST, 404: NOT_FOUND, 409: CONFLICT},
    )
    @action(detail=True, methods=["post"], url_path="bookings")
    def bookings(self, request, pk=None):
        """Book this quote. Body: shipper_contact, receiver_contact, optional special_instructions.

        Order: 404 for an unknown quote, then 400 for a bad body, then 409 for a state conflict.
        """
        quote = self.get_object()
        shipper, receiver, instructions, errors = _booking_input(request.data)
        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            booking = book_quote(quote, shipper, receiver, instructions, serializers.get_now())
        except BookingConflict as error:
            return _conflict(error)
        booking = Booking.objects.select_related("quote").get(pk=booking.pk)
        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)


def _conflict(error: BookingConflict) -> Response:
    return Response({"detail": str(error)}, status=status.HTTP_409_CONFLICT)


def _contact_errors(data, key: str, clean) -> tuple[object, dict]:
    """Run one contact through `clean`; return (contact, {key: errors}) with errors empty if ok."""
    if key not in data:
        return None, {key: ["This field is required."]}
    if not isinstance(data[key], dict):
        return None, {key: {"non_field_errors": ["Enter the contact as an object."]}}
    contact, errors = clean(data[key])
    return contact, ({key: errors} if errors else {})


def _booking_input(data):
    """Check a booking request body. Returns (shipper, receiver, instructions, errors)."""
    if not isinstance(data, dict):
        return None, None, "", {"non_field_errors": ["Send a JSON object."]}
    shipper, errors = _contact_errors(data, "shipper_contact", contacts.clean_contact)
    receiver, receiver_errors = _contact_errors(data, "receiver_contact", contacts.clean_contact)
    errors.update(receiver_errors)
    instructions, instruction_errors = contacts.clean_instructions(data.get("special_instructions"))
    if instruction_errors:
        errors["special_instructions"] = instruction_errors
    return shipper, receiver, instructions, errors


STATUS_FILTER = OpenApiParameter(
    "status",
    str,
    enum=list(BookingStatus.values),
    description="Only bookings with this status. Leave out (or empty) for all.",
)
SEARCH_FILTER = OpenApiParameter(
    "search",
    str,
    description=(
        "Words to look for, up to 5 words and 100 characters. Every word must match: a word "
        "matches a booking that has that booking number (BK-000012 or 12), or whose origin city, "
        "destination city or carrier name contains it, ignoring case. Leave out (or empty) for all."
    ),
)
PICKUP_FROM_FILTER = OpenApiParameter(
    "pickup_from",
    OpenApiTypes.DATE,
    description="Only bookings picked up on this day or later (YYYY-MM-DD). Leave out for any.",
)
PICKUP_TO_FILTER = OpenApiParameter(
    "pickup_to",
    OpenApiTypes.DATE,
    description="Only bookings picked up on this day or earlier (YYYY-MM-DD). Leave out for any.",
)


@extend_schema_view(
    list=extend_schema(
        parameters=[STATUS_FILTER, SEARCH_FILTER, PICKUP_FROM_FILTER, PICKUP_TO_FILTER],
        responses={200: BookingSummarySerializer(many=True), 400: BAD_REQUEST},
    ),
    retrieve=extend_schema(responses={200: BookingSerializer, 404: NOT_FOUND}),
)
class BookingViewSet(mixins.RetrieveModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    """The signed-in shipper's bookings: a paginated list, and one booking with its bill of
    lading, pallet labels, tracking events, and cancellation.

    The list is paginated (page size set in settings), newest booked first, and can be filtered
    with `?status=`, `?search=` and `?pickup_from=` / `?pickup_to=` (Slice 14); the filters
    combine. Bookings cannot be created here, updated or deleted except by cancelling (405).
    Errors: 400 for a bad body or a bad filter (`status`, then `search`, then the dates), 404 for
    an unknown booking, 409 when the booking's state blocks the request.
    """

    queryset = Booking.objects.select_related("quote").prefetch_related("events")
    serializer_class = BookingSerializer

    def get_serializer_class(self):
        return BookingSummarySerializer if self.action == "list" else BookingSerializer

    def get_queryset(self):
        queryset = super().get_queryset().filter(quote__quote_request__owner=self.request.user)
        if self.action == "list":
            # A row needs the quote's request (route, pickup date, items) but not the events.
            queryset = queryset.select_related("quote__quote_request").prefetch_related(
                "quote__quote_request__handling_units"
            )
        return queryset

    def filter_queryset(self, queryset):
        if self.action == "list":
            queryset = apply_filters(queryset, read_filters(self.request.query_params))
        return super().filter_queryset(queryset)

    @extend_schema(responses={200: BillOfLadingSerializer, 404: NOT_FOUND})
    @action(detail=True, methods=["get"], url_path="bill-of-lading")
    def bill_of_lading(self, request, pk=None):
        """The bill of lading stored when the booking was made (no price or fees)."""
        return Response(self.get_object().bill_of_lading)

    @extend_schema(responses={200: LabelsResponseSerializer, 404: NOT_FOUND, 409: CONFLICT})
    @action(detail=True, methods=["get"], url_path="labels")
    def labels(self, request, pk=None):
        """One label per physical unit, built from the stored bill of lading."""
        booking = self.get_object()
        if booking.status == BookingStatus.CANCELLED:
            return Response(
                {"detail": "Labels are not available for a cancelled booking."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response({"labels": build_labels(booking.bill_of_lading)})

    @extend_schema(responses={200: TrackingEventsResponseSerializer, 404: NOT_FOUND})
    @action(detail=True, methods=["get"], url_path="events")
    def events(self, request, pk=None):
        """The booking's tracking events, oldest first. Read-only: events are recorded by staff
        (admin screen or the advance_booking command) or by a carrier's signed update, never by
        the shipper."""
        events = self.get_object().events.all()
        return Response({"events": TrackingEventSerializer(events, many=True).data})

    @extend_schema(
        request=CancelBodySerializer,
        responses={200: BookingSerializer, 400: BAD_REQUEST, 404: NOT_FOUND, 409: CONFLICT},
    )
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        """Cancel a booked booking. Body: {"reason": "..."} (required, at most 200 characters)."""
        booking = self.get_object()
        data = request.data if isinstance(request.data, dict) else {}
        reason, errors = contacts.clean_cancel_reason(data.get("reason"))
        if errors:
            return Response({"reason": errors}, status=status.HTTP_400_BAD_REQUEST)
        try:
            cancelled = cancel_booking(booking, reason, serializers.get_now())
        except BookingConflict as error:
            return _conflict(error)
        return Response(BookingSerializer(cancelled).data)


class ClassPreviewView(APIView):
    """POST: density and suggested class for one unit's weight and dimensions (Slice 5).

    Calculates only. The unit is built in memory so the model's own `density` and
    `suggested_class` do the work; it is never saved and no quote request is touched.
    """

    permission_classes = [AllowAny]  # reads constants or calculates; touches no record
    throttle_classes = [PreviewThrottle]  # Slice 16

    @extend_schema(
        request=ClassPreviewSerializer,
        parameters=[RETRY_AFTER],
        responses={200: ClassPreviewResultSerializer, 400: BAD_REQUEST, 429: TOO_MANY_REQUESTS},
    )
    def post(self, request):
        serializer = ClassPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        unit = HandlingUnit(**serializer.validated_data)
        return Response(ClassPreviewResultSerializer(unit).data)


class PickupDatesView(APIView):
    """GET: the next pickup dates the quote rules accept, for the form's one-click choices
    (Slice 20).

    Holds no rule of its own: today comes from the function the quote validation uses and the
    dates from `pickup.suggested_pickup_dates`, so the answer cannot disagree with the rules.
    """

    permission_classes = [AllowAny]  # reads the clock; touches no record

    @extend_schema(responses={200: PickupDatesSerializer})
    def get(self, request):
        today = serializers.get_today()
        dates = pickup.suggested_pickup_dates(today)
        return Response(PickupDatesSerializer({"dates": dates}).data)


class LimitsView(APIView):
    """GET: the limits the front end needs for counters and friendly messages (Slice 5).

    Holds no numbers of its own: each value is read from the constant the validation uses, at
    the moment of the request, so the answer cannot disagree with the rules.
    """

    permission_classes = [AllowAny]  # reads constants or calculates; touches no record

    @extend_schema(responses={200: LimitsSerializer})
    def get(self, request):
        minimum = models.MIN_UNIT_VALUE
        return Response(
            {
                "unit": {
                    "weight_lb": {"min": minimum, "max": models.MAX_WEIGHT_LB},
                    "length_in": {"min": minimum, "max": models.MAX_LENGTH_IN},
                    "width_in": {"min": minimum, "max": models.MAX_WIDTH_IN},
                    "height_in": {"min": minimum, "max": models.MAX_HEIGHT_IN},
                },
                "text": {
                    "special_instructions_max": contacts.INSTRUCTIONS_MAX_LENGTH,
                    "cancel_reason_max": contacts.CANCEL_REASON_MAX_LENGTH,
                },
            }
        )


class PricePreviewView(APIView):
    """POST: one price per carrier for a shipment, without saving anything (Slice 5).

    Prices with the same function a real quote uses, so the two cannot disagree. The units are
    built in memory (like the class preview) so the model's own suggested class prices a unit
    whose class is blank. No quote request, quote or booking is created.
    """

    permission_classes = [AllowAny]  # reads constants or calculates; touches no record
    throttle_classes = [PreviewThrottle]  # Slice 16

    @extend_schema(
        request=PricePreviewSerializer,
        parameters=[RETRY_AFTER],
        responses={
            200: PricePreviewResultSerializer,
            400: BAD_REQUEST,
            429: TOO_MANY_REQUESTS,
            503: NO_TARIFF,
        },
    )
    def post(self, request):
        serializer = PricePreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        units = [HandlingUnit(**unit) for unit in data["handling_units"]]
        try:
            priced = price_with_every_carrier(
                current_tariff_version(),
                units,
                unit_classes(units),
                origin_postal_code=data["origin_postal_code"],
                destination_postal_code=data["destination_postal_code"],
                origin_location_type=data["origin_location_type"],
                destination_location_type=data["destination_location_type"],
                liftgate_requested=data.get("liftgate_requested", False),
                appointment_requested=data.get("appointment_requested", False),
            )
        except NoTariffError as error:
            return Response({"detail": str(error)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response(
            {
                "note": serializers.PRICE_PREVIEW_NOTE,
                "prices": PricePreviewPriceSerializer(priced, many=True).data,
            }
        )


NOT_VALID = "The signature is not valid."
TOO_OLD = "The request is too old or too new. Check the sender's clock."
NO_BOOKING = "There is no booking with that number for this carrier."


def webhook_now():
    """The current time for carrier updates. A small function so tests can fix the time."""
    return timezone.now()


def existing_event(booking, event_id: str):
    """The event already recorded for this booking with the carrier's `event_id`, or None."""
    return TrackingEvent.objects.filter(booking=booking, external_id=event_id).first()


def _booking_for_carrier(number: str, carrier: str):
    """The booking with this booking number made with `carrier`, or None for anything else
    (no such number, a malformed one, or another carrier's booking: all look the same)."""
    number = number.strip().upper()
    prefix, _, digits = number.partition("-")
    if prefix != "BK" or not digits.isascii() or not digits.isdigit() or len(digits) > 9:
        return None
    booking = Booking.objects.select_related("quote").filter(pk=int(digits)).first()
    if booking is None or booking.booking_number != number:
        return None
    return booking if booking.quote.carrier_code == carrier else None


def _carrier_answer(booking, event, duplicate: bool) -> Response:
    data = {
        "booking_number": booking.booking_number,
        "event_id": event.external_id,
        "status": event.status,
        "duplicate": duplicate,
    }
    return Response(data, status=status.HTTP_200_OK if duplicate else status.HTTP_201_CREATED)


class CarrierUpdateView(APIView):
    """POST: a carrier reports that a booking was picked up, is in transit or was delivered.

    Open to the public, so the signature is the only gate (see `quotes/carrier_webhooks.py`).
    Nothing is said about why a request failed until its signature has been checked: an unknown
    carrier, a missing header and a wrong signature all get the same 401. After that, the
    update goes through `record_event`, the same rules staff updates follow.
    """

    authentication_classes: list = []  # no session, so no CSRF token is asked for
    permission_classes = [AllowAny]  # the signature is checked below

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "X-Carrier",
                str,
                OpenApiParameter.HEADER,
                required=True,
                description="The carrier's code, for example `mid`.",
            ),
            OpenApiParameter(
                "X-Timestamp",
                int,
                OpenApiParameter.HEADER,
                required=True,
                description="Unix time in seconds. Refused when more than 5 minutes from ours.",
            ),
            OpenApiParameter(
                "X-Signature",
                str,
                OpenApiParameter.HEADER,
                required=True,
                description=(
                    "Hex HMAC-SHA256, made with the carrier's secret, of the text "
                    "`<X-Timestamp>.<raw request body>`."
                ),
            ),
        ],
        request=CarrierUpdateSerializer,
        responses={
            200: CarrierUpdateResultSerializer,
            201: CarrierUpdateResultSerializer,
            400: BAD_REQUEST,
            401: UNAUTHORIZED_SIGNATURE,
            404: NOT_FOUND,
            409: CONFLICT,
        },
        auth=[],
    )
    def post(self, request):
        """Record one progress update from a carrier. Responses: 201 recorded; 200 the same
        `event_id` was already recorded (nothing new); 409 the booking cannot take that step."""
        raw = request.body
        carrier = request.META.get("HTTP_X_CARRIER", "")
        timestamp = request.META.get("HTTP_X_TIMESTAMP", "")
        signature = request.META.get("HTTP_X_SIGNATURE", "")
        secret = settings.CARRIER_WEBHOOK_SECRETS.get(carrier)
        if not secret or not verify(secret, timestamp, raw, signature):
            return Response({"detail": NOT_VALID}, status=status.HTTP_401_UNAUTHORIZED)
        now = webhook_now()
        tolerance = settings.CARRIER_WEBHOOK_TOLERANCE_SECONDS
        if abs(int(timestamp) - now.timestamp()) > tolerance:
            return Response({"detail": TOO_OLD}, status=status.HTTP_401_UNAUTHORIZED)

        try:
            data = json.loads(raw)
        except ValueError:
            return Response(
                {"detail": "The body is not valid JSON."}, status=status.HTTP_400_BAD_REQUEST
            )
        if not isinstance(data, dict):
            return Response(
                {"detail": "The body must be a JSON object."}, status=status.HTTP_400_BAD_REQUEST
            )
        serializer = CarrierUpdateSerializer(data=data, context={"now": now})
        serializer.is_valid(raise_exception=True)
        update = serializer.validated_data

        booking = _booking_for_carrier(update["booking_number"], carrier)
        if booking is None:
            return Response({"detail": NO_BOOKING}, status=status.HTTP_404_NOT_FOUND)
        repeat = existing_event(booking, update["event_id"])
        if repeat is not None:
            return _carrier_answer(booking, repeat, duplicate=True)
        if update["occurred_at"] < booking.booked_at:
            raise ValidationError({"occurred_at": ["The time is before the booking was made."]})

        try:
            event = record_event(
                booking,
                update["status"],
                now,
                source="api",
                occurred_at=update["occurred_at"],
                location=update.get("location", ""),
                note=update.get("note", ""),
                external_id=update["event_id"],
            )
        except (BookingConflict, IntegrityError) as error:
            # Two copies of one update can arrive together. The second finds the first already
            # recorded (a refused step or a uniqueness clash); that is a repeat, not an error.
            repeat = TrackingEvent.objects.filter(
                booking=booking, external_id=update["event_id"]
            ).first()
            if repeat is not None:
                return _carrier_answer(booking, repeat, duplicate=True)
            if isinstance(error, BookingConflict):
                return _conflict(error)
            raise
        return _carrier_answer(booking, event, duplicate=False)
