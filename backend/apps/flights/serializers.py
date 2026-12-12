from decimal import Decimal

from rest_framework import serializers

from .models import Flight


class FlightSerializer(serializers.ModelSerializer):
    """Public/authenticated read serializer for flights."""

    class Meta:
        model = Flight
        fields = (
            "id",
            "flight_number",
            "airline",
            "origin_airport",
            "destination_airport",
            "origin_city",
            "destination_city",
            "departure_time",
            "arrival_time",
            "price",
            "total_seats",
            "available_seats",
            "status",
            "delay_minutes",
            "status_updated_at",
            "callsign",
            "icao24",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "status_updated_at", "created_at", "updated_at")


class AdminFlightWriteSerializer(serializers.ModelSerializer):
    """Serializer for creating and updating flights in the admin API."""

    available_seats = serializers.IntegerField(required=False, min_value=0)

    class Meta:
        model = Flight
        fields = (
            "id",
            "flight_number",
            "airline",
            "origin_airport",
            "destination_airport",
            "origin_city",
            "destination_city",
            "departure_time",
            "arrival_time",
            "price",
            "total_seats",
            "available_seats",
            "status",
            "delay_minutes",
            "callsign",
            "icao24",
        )
        read_only_fields = ("id",)

    def validate_origin_airport(self, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) != 3 or not cleaned.isalpha():
            raise serializers.ValidationError("Origin airport must be a 3-letter IATA code.")
        return cleaned

    def validate_destination_airport(self, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) != 3 or not cleaned.isalpha():
            raise serializers.ValidationError("Destination airport must be a 3-letter IATA code.")
        return cleaned

    def validate_price(self, value: Decimal) -> Decimal:
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Price cannot be negative.")
        return value

    def validate(self, attrs: dict) -> dict:
        instance = self.instance
        origin = attrs.get("origin_airport", getattr(instance, "origin_airport", None))
        destination = attrs.get("destination_airport", getattr(instance, "destination_airport", None))
        if origin and destination and origin == destination:
            raise serializers.ValidationError({"destination_airport": ["Destination airport must differ from origin."]})

        departure = attrs.get("departure_time", getattr(instance, "departure_time", None))
        arrival = attrs.get("arrival_time", getattr(instance, "arrival_time", None))
        if departure and arrival and arrival <= departure:
            raise serializers.ValidationError({"arrival_time": ["Arrival time must be after departure time."]})

        total_seats = attrs.get("total_seats", getattr(instance, "total_seats", None))
        available_seats = attrs.get(
            "available_seats",
            getattr(instance, "available_seats", total_seats),
        )
        if total_seats is not None and total_seats < 1:
            raise serializers.ValidationError({"total_seats": ["Total seats must be at least 1."]})
        if available_seats is not None and total_seats is not None and available_seats > total_seats:
            raise serializers.ValidationError({"available_seats": ["Available seats cannot exceed total seats."]})

        if instance is None and "available_seats" not in attrs and total_seats is not None:
            attrs["available_seats"] = total_seats

        return attrs


class FlightStatusUpdateSerializer(serializers.Serializer):
    """Serializer for updating a flight's operational status."""

    status = serializers.ChoiceField(choices=Flight.Status.choices)
    delay_minutes = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=2880)

    def validate(self, attrs: dict) -> dict:
        flight_status = attrs["status"]
        delay_minutes = attrs.get("delay_minutes")
        if flight_status == Flight.Status.DELAYED and delay_minutes is None:
            raise serializers.ValidationError(
                {"delay_minutes": ["Please provide delay_minutes when setting status to Delayed."]}
            )
        if flight_status != Flight.Status.DELAYED and "delay_minutes" not in attrs:
            attrs["delay_minutes"] = None
        return attrs


class LiveFlightStatusSerializer(serializers.Serializer):
    """Response schema for the live flight status endpoint."""

    source = serializers.ChoiceField(choices=["airlabs", "opensky", "mock"])
    status = serializers.CharField()
    delay_minutes = serializers.IntegerField(allow_null=True)
    latitude = serializers.FloatField(allow_null=True)
    longitude = serializers.FloatField(allow_null=True)
    altitude = serializers.FloatField(allow_null=True)
    speed = serializers.FloatField(allow_null=True)
    last_updated = serializers.CharField()
    is_live = serializers.BooleanField()
