from django import forms
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.utils import timezone

from .booking_service import BookingConflict, check_change, record_event
from .models import (
    AccessorialFee,
    Booking,
    CarrierTariff,
    Quote,
    QuotedUnit,
    QuoteLineItem,
    TariffVersion,
    TrackingEvent,
    WeightBreakRate,
)


class ReadOnlyAdmin(admin.ModelAdmin):
    """Tariff, quote and booking rows are history: the admin shows them but cannot change them."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


for model in (
    TariffVersion,
    CarrierTariff,
    WeightBreakRate,
    AccessorialFee,
    Quote,
    QuoteLineItem,
    QuotedUnit,
    Booking,
):
    admin.site.register(model, ReadOnlyAdmin)


class TrackingEventForm(forms.ModelForm):
    """Add an event: booking, status, location and note. The time is always "now"."""

    class Meta:
        model = TrackingEvent
        fields = ["booking", "status", "location", "note"]

    def clean(self):
        cleaned = super().clean()
        booking, status = cleaned.get("booking"), cleaned.get("status")
        if booking and status:
            try:  # Only checks; saving goes through record_event in save_model.
                check_change(booking.status, status)
            except BookingConflict as error:
                raise ValidationError(str(error)) from error
        return cleaned


@admin.register(TrackingEvent)
class TrackingEventAdmin(admin.ModelAdmin):
    """Staff add events here; events cannot be changed or deleted."""

    form = TrackingEventForm
    list_display = ["booking", "status", "occurred_at", "location", "source"]
    list_filter = ["status"]

    def has_change_permission(self, request, obj=None):
        return obj is None and super().has_change_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        data = form.cleaned_data
        obj.pk = record_event(
            data["booking"],
            data["status"],
            timezone.now(),
            source="admin",
            location=data["location"],
            note=data["note"],
            recorded_by=request.user,
        ).pk
