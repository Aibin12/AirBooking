from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.utils import generate_booking_reference


class Booking(models.Model):
    """Flight reservation with server-computed price and simulated payment audit state."""

    class PaymentStatus(models.TextChoices):
        PENDING = "Pending", "Pending"
        COMPLETED = "Completed", "Completed"
        FAILED = "Failed", "Failed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="bookings",
    )
    flight = models.ForeignKey(
        "flights.Flight",
        on_delete=models.PROTECT,
        related_name="bookings",
    )
    seats_booked = models.PositiveSmallIntegerField()
    total_price = models.DecimalField(max_digits=10, decimal_places=2)
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_index=True,
    )
    payment_last4 = models.CharField(max_length=4, blank=True, default="")
    booking_reference = models.CharField(max_length=12, unique=True, db_index=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(seats_booked__gte=1) & Q(seats_booked__lte=9),
                name="booking_seats_between_1_and_9",
            ),
            models.CheckConstraint(
                condition=Q(total_price__gte=Decimal("0.00")),
                name="booking_total_price_non_negative",
            ),
        ]

    @classmethod
    def generate_unique_reference(cls) -> str:
        for _ in range(20):
            candidate = generate_booking_reference()
            if not cls.objects.filter(booking_reference=candidate).exists():
                return candidate
        raise RuntimeError("Unable to generate a unique booking reference.")

    def save(self, *args, **kwargs):
        if not self.booking_reference:
            self.booking_reference = self.generate_unique_reference()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.booking_reference} - {self.user.email} ({self.payment_status})"
