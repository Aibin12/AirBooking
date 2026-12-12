import logging
from decimal import Decimal

from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException

from apps.flights.models import Flight
from .models import Booking
from .payment import process_simulated_payment

logger = logging.getLogger(__name__)


class InsufficientSeatsException(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Not enough available seats on this flight."
    default_code = "insufficient_seats"


class FlightUnavailableException(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This flight is unavailable for booking (cancelled or already departed)."
    default_code = "flight_unavailable"


class PaymentFailedException(APIException):
    status_code = status.HTTP_402_PAYMENT_REQUIRED
    default_detail = "Payment was declined. No seats were reserved."
    default_code = "payment_failed"


class _PaymentDeclinedRollback(Exception):
    def __init__(self, last4: str, total_price: Decimal):
        self.last4 = last4
        self.total_price = total_price


def create_booking(*, user, flight_id: int, seats_booked: int, payment_data: dict) -> Booking:
    """
    Atomically deduct seats using a conditional UPDATE, compute price server-side,
    run simulated payment, and roll back seat deduction if payment fails.
    """
    get_object_or_404(Flight, pk=flight_id)

    try:
        with transaction.atomic():
            # select_for_update is effective on PostgreSQL and a harmless no-op on SQLite.
            Flight.objects.select_for_update().filter(pk=flight_id).first()

            now = timezone.now()
            updated_rows = Flight.objects.filter(
                pk=flight_id,
                available_seats__gte=seats_booked,
                status__in=Flight.BOOKABLE_STATUSES,
                departure_time__gt=now,
            ).update(available_seats=F("available_seats") - seats_booked)

            if updated_rows == 0:
                latest_flight = Flight.objects.get(pk=flight_id)
                if latest_flight.status not in Flight.BOOKABLE_STATUSES or latest_flight.departure_time <= now:
                    raise FlightUnavailableException()
                raise InsufficientSeatsException()

            unit_price = Flight.objects.values_list("price", flat=True).get(pk=flight_id)
            total_price = (unit_price * seats_booked).quantize(Decimal("0.01"))

            payment_result = process_simulated_payment(
                card_holder=payment_data["card_holder"],
                card_number=payment_data["card_number"],
                expiry=payment_data["expiry"],
                cvv=payment_data["cvv"],
                amount=total_price,
            )

            if not payment_result.success:
                raise _PaymentDeclinedRollback(last4=payment_result.last4, total_price=total_price)

            booking = Booking.objects.create(
                user=user,
                flight_id=flight_id,
                seats_booked=seats_booked,
                total_price=total_price,
                payment_status=Booking.PaymentStatus.COMPLETED,
                payment_last4=payment_result.last4,
            )
            logger.info(
                "Created booking %s for user=%s flight_id=%s seats=%s total=%s",
                booking.booking_reference,
                user.email,
                flight_id,
                seats_booked,
                total_price,
            )
            return booking
    except _PaymentDeclinedRollback as exc:
        # Persist failed payment audit record outside the rolled-back seat transaction.
        failed_booking = Booking.objects.create(
            user=user,
            flight_id=flight_id,
            seats_booked=seats_booked,
            total_price=exc.total_price,
            payment_status=Booking.PaymentStatus.FAILED,
            payment_last4=exc.last4,
        )
        logger.warning(
            "Payment declined for user=%s flight_id=%s audit_ref=%s (last4=%s); seats rolled back.",
            user.email,
            flight_id,
            failed_booking.booking_reference,
            exc.last4,
        )
        raise PaymentFailedException()
