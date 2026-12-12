from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinLengthValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone


class Flight(models.Model):
    """Scheduled flight with seat inventory and operational status."""

    class Status(models.TextChoices):
        ON_TIME = "On-time", "On-time"
        DELAYED = "Delayed", "Delayed"
        BOARDING = "Boarding", "Boarding"
        DEPARTED = "Departed", "Departed"
        ARRIVED = "Arrived", "Arrived"
        CANCELLED = "Cancelled", "Cancelled"

    BOOKABLE_STATUSES = {
        Status.ON_TIME,
        Status.DELAYED,
        Status.BOARDING,
    }

    flight_number = models.CharField(max_length=20, db_index=True)
    airline = models.CharField(max_length=100)
    origin_airport = models.CharField(
        max_length=3,
        validators=[MinLengthValidator(3)],
        db_index=True,
    )
    destination_airport = models.CharField(
        max_length=3,
        validators=[MinLengthValidator(3)],
        db_index=True,
    )
    origin_city = models.CharField(max_length=100)
    destination_city = models.CharField(max_length=100)
    departure_time = models.DateTimeField(db_index=True)
    arrival_time = models.DateTimeField()
    price = models.DecimalField(max_digits=10, decimal_places=2)
    total_seats = models.PositiveIntegerField()
    available_seats = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ON_TIME,
        db_index=True,
    )
    delay_minutes = models.PositiveIntegerField(null=True, blank=True)
    status_updated_at = models.DateTimeField(default=timezone.now)
    callsign = models.CharField(max_length=20, blank=True, default="")
    icao24 = models.CharField(max_length=12, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["departure_time", "price"]
        indexes = [
            models.Index(fields=["origin_airport", "destination_airport", "departure_time"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(available_seats__gte=0) & Q(available_seats__lte=F("total_seats")),
                name="flight_available_seats_within_total",
            ),
            models.CheckConstraint(
                condition=Q(arrival_time__gt=F("departure_time")),
                name="flight_arrival_after_departure",
            ),
            models.CheckConstraint(
                condition=Q(price__gte=Decimal("0.00")),
                name="flight_price_non_negative",
            ),
            models.CheckConstraint(
                condition=~Q(origin_airport=F("destination_airport")),
                name="flight_origin_ne_destination",
            ),
        ]

    def clean(self):
        super().clean()
        if self.origin_airport:
            self.origin_airport = self.origin_airport.strip().upper()
        if self.destination_airport:
            self.destination_airport = self.destination_airport.strip().upper()

        if self.origin_airport and len(self.origin_airport) != 3:
            raise ValidationError({"origin_airport": "IATA code must be exactly 3 characters."})
        if self.destination_airport and len(self.destination_airport) != 3:
            raise ValidationError({"destination_airport": "IATA code must be exactly 3 characters."})
        if self.origin_airport and self.destination_airport and self.origin_airport == self.destination_airport:
            raise ValidationError({"destination_airport": "Destination airport must differ from origin airport."})
        if self.departure_time and self.arrival_time and self.arrival_time <= self.departure_time:
            raise ValidationError({"arrival_time": "Arrival time must be after departure time."})
        if self.available_seats is not None and self.total_seats is not None:
            if self.available_seats < 0 or self.available_seats > self.total_seats:
                raise ValidationError({"available_seats": "Available seats must be between 0 and total seats."})
        if self.price is not None and self.price < Decimal("0.00"):
            raise ValidationError({"price": "Price cannot be negative."})

    def save(self, *args, **kwargs):
        if self.origin_airport:
            self.origin_airport = self.origin_airport.strip().upper()
        if self.destination_airport:
            self.destination_airport = self.destination_airport.strip().upper()
        if self.flight_number:
            self.flight_number = self.flight_number.strip().upper()
        if self.callsign:
            self.callsign = self.callsign.strip().upper()
        if self.icao24:
            self.icao24 = self.icao24.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.flight_number}: {self.origin_airport} -> {self.destination_airport} ({self.departure_time:%Y-%m-%d %H:%M})"
