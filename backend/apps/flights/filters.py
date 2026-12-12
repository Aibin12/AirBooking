from datetime import date

from django.db.models import Q, QuerySet
from django.utils import timezone
from rest_framework import serializers

from .models import Flight


class FlightSearchParamSerializer(serializers.Serializer):
    """Validates flight search query parameters and produces 400 field errors on bad input."""

    ALLOWED_ORDERING = ("price", "-price", "departure_time", "-departure_time")

    origin = serializers.CharField(required=False, allow_blank=True)
    destination = serializers.CharField(required=False, allow_blank=True)
    airport = serializers.CharField(required=False, allow_blank=True)
    date = serializers.DateField(required=False, input_formats=["%Y-%m-%d"])
    available_only = serializers.BooleanField(required=False, default=False)
    min_seats = serializers.IntegerField(required=False, min_value=1, max_value=1000)
    ordering = serializers.ChoiceField(
        required=False,
        choices=ALLOWED_ORDERING,
        default="departure_time",
    )

    def _validate_iata(self, value: str, field_name: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned:
            return ""
        if len(cleaned) != 3 or not cleaned.isalpha():
            raise serializers.ValidationError(f"{field_name.capitalize()} must be a 3-letter IATA airport code.")
        return cleaned

    def validate_origin(self, value: str) -> str:
        return self._validate_iata(value, "origin")

    def validate_destination(self, value: str) -> str:
        return self._validate_iata(value, "destination")

    def validate_airport(self, value: str) -> str:
        return self._validate_iata(value, "airport")


def filter_flights_queryset(params: dict, base_qs: QuerySet[Flight] | None = None) -> QuerySet[Flight]:
    """Apply validated search parameters to the Flight queryset."""
    qs = base_qs if base_qs is not None else Flight.objects.all()
    now = timezone.now()

    # Exclude past departures by default
    qs = qs.filter(departure_time__gt=now)

    origin = params.get("origin")
    destination = params.get("destination")
    airport = params.get("airport")
    travel_date: date | None = params.get("date")
    available_only: bool = params.get("available_only", False)
    min_seats: int | None = params.get("min_seats")
    ordering: str = params.get("ordering") or "departure_time"

    if origin:
        qs = qs.filter(origin_airport=origin)
    if destination:
        qs = qs.filter(destination_airport=destination)
    if airport:
        qs = qs.filter(Q(origin_airport=airport) | Q(destination_airport=airport))
    if travel_date:
        qs = qs.filter(departure_time__date=travel_date)
    if available_only:
        qs = qs.filter(available_seats__gt=0, status__in=Flight.BOOKABLE_STATUSES)
    if min_seats is not None:
        qs = qs.filter(available_seats__gte=min_seats)

    return qs.order_by(ordering, "id")
