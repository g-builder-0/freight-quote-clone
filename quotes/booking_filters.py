"""Slice 14: the filters on the shipper's list of bookings (D-036 to D-042).

`read_filters` checks the query string, one rule at a time in a fixed order (status, search,
pickup_from, pickup_to, then the range), and raises the first problem as a 400. `apply_filters`
narrows a queryset. Everything combines with AND. The caller has already limited the queryset to
the signed-in shipper's own bookings; nothing here widens it.
"""

import re
from dataclasses import dataclass
from datetime import date

from django.db.models import Q, QuerySet
from rest_framework.exceptions import ValidationError

from .models import BookingStatus

MAX_SEARCH_CHARACTERS = 100
MAX_SEARCH_WORDS = 5
# A word that is a booking number: "BK-000012" in any case, or just the digits.
_BOOKING_NUMBER = re.compile(r"(?:bk-)?([0-9]+)", re.IGNORECASE)
_DAY = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


@dataclass(frozen=True)
class BookingFilters:
    status: str = ""
    words: tuple[str, ...] = ()
    pickup_from: date | None = None
    pickup_to: date | None = None


def _day(params, name: str) -> date | None:
    text = params.get(name, "")
    if text == "":
        return None
    try:
        if _DAY.fullmatch(text):
            return date.fromisoformat(text)
    except ValueError:
        pass
    raise ValidationError({name: ["Use a real date written as YYYY-MM-DD."]})


def read_filters(params) -> BookingFilters:
    """The filters named in the query string, or a 400 for the first one that is wrong."""
    status = params.get("status", "")
    if status and status not in BookingStatus.values:
        allowed = ", ".join(BookingStatus.values)
        raise ValidationError({"status": [f"Choose one of: {allowed}."]})

    text = params.get("search", "").strip()
    if len(text) > MAX_SEARCH_CHARACTERS:
        raise ValidationError(
            {"search": [f"Use at most {MAX_SEARCH_CHARACTERS} characters to search."]}
        )
    words = tuple(text.split())
    if len(words) > MAX_SEARCH_WORDS:
        raise ValidationError({"search": [f"Use at most {MAX_SEARCH_WORDS} words to search."]})

    pickup_from = _day(params, "pickup_from")
    pickup_to = _day(params, "pickup_to")
    if pickup_from and pickup_to and pickup_from > pickup_to:
        raise ValidationError({"pickup_from": ["pickup_from must not be after pickup_to."]})
    return BookingFilters(status, words, pickup_from, pickup_to)


def _word_matches(word: str) -> Q:
    """A booking matches a word if it is its number or a city or the carrier name has the word."""
    matches = (
        Q(quote__quote_request__origin_city__icontains=word)
        | Q(quote__quote_request__destination_city__icontains=word)
        | Q(quote__carrier_name__icontains=word)
    )
    number = _BOOKING_NUMBER.fullmatch(word)
    if number:
        # A number too big for the database answers "no booking": Django does not raise for it.
        matches |= Q(pk=int(number.group(1)))
    return matches


def apply_filters(queryset: QuerySet, filters: BookingFilters) -> QuerySet:
    if filters.status:
        queryset = queryset.filter(status=filters.status)
    for word in filters.words:
        queryset = queryset.filter(_word_matches(word))
    if filters.pickup_from:
        queryset = queryset.filter(quote__quote_request__pickup_date__gte=filters.pickup_from)
    if filters.pickup_to:
        queryset = queryset.filter(quote__quote_request__pickup_date__lte=filters.pickup_to)
    return queryset
