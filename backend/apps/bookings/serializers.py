from rest_framework import serializers

from apps.flights.serializers import FlightSerializer
from .models import Booking
from .payment import normalize_card_number, validate_cvv, validate_expiry


class PaymentInputSerializer(serializers.Serializer):
    card_holder = serializers.CharField(max_length=120)
    card_number = serializers.CharField(write_only=True)
    expiry = serializers.CharField(max_length=7)
    cvv = serializers.CharField(write_only=True, max_length=4)

    def validate_card_holder(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Card holder name is required.")
        return cleaned

    def validate_card_number(self, value: str) -> str:
        try:
            return normalize_card_number(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))

    def validate_expiry(self, value: str) -> str:
        try:
            validate_expiry(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))
        return value.strip()

    def validate_cvv(self, value: str) -> str:
        try:
            return validate_cvv(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))


class BookingCreateSerializer(serializers.Serializer):
    flight = serializers.IntegerField(min_value=1)
    seats_booked = serializers.IntegerField(min_value=1, max_value=9)
    payment = PaymentInputSerializer()


class BookingSerializer(serializers.ModelSerializer):
    flight = FlightSerializer(read_only=True)

    class Meta:
        model = Booking
        fields = (
            "id",
            "booking_reference",
            "flight",
            "seats_booked",
            "total_price",
            "payment_status",
            "payment_last4",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields
