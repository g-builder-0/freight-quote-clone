"""The shipper's address book (Slice 15): saved contacts for filling in a booking.

`GET/POST /api/saved-contacts/` and `GET/PUT/PATCH/DELETE /api/saved-contacts/{id}/`, signed-in
only. Only the signed-in account's own entries exist as far as the API is concerned: another
account's entry is a 404, the same answer as for one that does not exist (D-053). A saved
contact is a convenience; a booking keeps its own copy of the values (D-052).
"""

from django.db import IntegrityError, transaction
from django.db.models.functions import Lower
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins, serializers, viewsets
from rest_framework.exceptions import ValidationError

from . import contacts
from .models import SAVED_CONTACT_LABEL_MAX_LENGTH, SAVED_CONTACT_LIMIT, SavedContact
from .schema_serializers import BAD_REQUEST, NOT_FOUND

DUPLICATE_LABEL = "You already have a contact with this label."
TOO_MANY = f"You can save up to {SAVED_CONTACT_LIMIT} contacts."
NOT_AN_OBJECT = "Send a JSON object."
CONTACT_FIELDS = ("name", "phone", "email")


def _text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


class SavedContactSerializer(serializers.ModelSerializer):
    """One entry. A body is checked by `to_internal_value`, which reuses the booking's contact
    rules, so a saved contact is always one a booking will accept (D-051).

    On a change, fields left out of a PATCH keep their stored values; a PUT must send them all.
    """

    class Meta:
        model = SavedContact
        fields = ["id", "label", "name", "phone", "email", "created_at"]
        read_only_fields = ["id", "created_at"]
        validators: list = []

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise ValidationError({"non_field_errors": [NOT_AN_OBJECT]})
        partial = bool(self.partial and self.instance is not None)
        errors: dict[str, list[str]] = {}

        def sent(field):
            """The field's value from the body, or the stored value for a PATCH that left it out."""
            if partial and field not in data:
                return getattr(self.instance, field)
            return data.get(field)

        label = _text(sent("label"))
        if not label:
            errors["label"] = ["Enter a label."]
        elif len(label) > SAVED_CONTACT_LABEL_MAX_LENGTH:
            errors["label"] = [
                f"A label can be at most {SAVED_CONTACT_LABEL_MAX_LENGTH} characters."
            ]
        elif self._label_is_taken(label):
            errors["label"] = [DUPLICATE_LABEL]

        cleaned, contact_errors = contacts.clean_contact({f: sent(f) for f in CONTACT_FIELDS})
        errors.update(contact_errors)

        if self.instance is None and self._count() >= SAVED_CONTACT_LIMIT:
            errors["non_field_errors"] = [TOO_MANY]
        if errors:
            raise ValidationError(errors)
        return {
            "label": label,
            "name": cleaned.name,
            "phone": cleaned.phone,
            "email": cleaned.email,
        }

    def _owner(self):
        return self.context["request"].user

    def _count(self) -> int:
        return SavedContact.objects.filter(owner=self._owner()).count()

    def _label_is_taken(self, label: str) -> bool:
        others = SavedContact.objects.filter(owner=self._owner())
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        return others.filter(label__iexact=label).exists()

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return SavedContact.objects.create(owner=self._owner(), **validated_data)
        except IntegrityError as error:
            # Two requests with the same label at once: the database's own rule caught the second.
            raise ValidationError({"label": [DUPLICATE_LABEL]}) from error

    def update(self, instance, validated_data):
        try:
            with transaction.atomic():
                return super().update(instance, validated_data)
        except IntegrityError as error:
            raise ValidationError({"label": [DUPLICATE_LABEL]}) from error


class SavedContactBodySerializer(serializers.Serializer):
    """The body of a create or change: the four things the shipper types. (The answer also holds
    the entry's id and when it was made.)"""

    label = serializers.CharField(max_length=SAVED_CONTACT_LABEL_MAX_LENGTH)
    name = serializers.CharField(max_length=contacts.NAME_MAX_LENGTH)
    phone = serializers.CharField(
        help_text="A US phone number in any common layout; it is stored as NNN-NNN-NNNN."
    )
    email = serializers.EmailField()


@extend_schema_view(
    list=extend_schema(description="The signed-in shipper's saved contacts, by label (not paged)."),
    create=extend_schema(
        request=SavedContactBodySerializer,
        responses={201: SavedContactSerializer, 400: BAD_REQUEST},
    ),
    retrieve=extend_schema(responses={200: SavedContactSerializer, 404: NOT_FOUND}),
    update=extend_schema(
        request=SavedContactBodySerializer,
        responses={200: SavedContactSerializer, 400: BAD_REQUEST, 404: NOT_FOUND},
    ),
    partial_update=extend_schema(
        request=SavedContactBodySerializer,
        responses={200: SavedContactSerializer, 400: BAD_REQUEST, 404: NOT_FOUND},
    ),
    destroy=extend_schema(responses={204: None, 404: NOT_FOUND}),
)
class SavedContactViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """The shipper's address book. The list is alphabetical by label and not paged: an account
    holds at most 50 entries, so one answer is always small."""

    queryset = SavedContact.objects.all()
    serializer_class = SavedContactSerializer
    pagination_class = None

    def get_queryset(self):
        # Only the signed-in shipper's own entries; anyone else's is a 404 (D-053).
        return super().get_queryset().filter(owner=self.request.user).order_by(Lower("label"), "id")
