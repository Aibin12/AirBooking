from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Sum
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bookings.models import Booking
from apps.core.permissions import IsAdminRole
from apps.flights.models import Flight

User = get_user_model()


class AdminStatsSerializer(serializers.Serializer):
    total_bookings = serializers.IntegerField()
    total_revenue = serializers.DecimalField(max_digits=12, decimal_places=2)
    bookings_by_payment_status = serializers.DictField(child=serializers.IntegerField())
    pending_users_count = serializers.IntegerField()
    flights_by_status = serializers.DictField(child=serializers.IntegerField())
    average_seat_occupancy_percent = serializers.FloatField()
    top_routes = serializers.ListField(child=serializers.DictField())


class AdminStatsView(APIView):
    """Efficient ORM-aggregated statistics for the Admin Dashboard."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        responses={200: AdminStatsSerializer},
        tags=["Admin - Stats"],
        summary="Get booking, revenue, user, and flight occupancy statistics",
    )
    def get(self, request):
        booking_agg = Booking.objects.aggregate(
            total_bookings=Count("id"),
            total_revenue=Sum(
                "total_price",
                filter=Q(payment_status=Booking.PaymentStatus.COMPLETED),
            ),
        )

        payment_counts = {choice: 0 for choice, _ in Booking.PaymentStatus.choices}
        for row in Booking.objects.values("payment_status").annotate(count=Count("id")):
            payment_counts[row["payment_status"]] = row["count"]

        pending_users_count = User.objects.filter(approval_status=User.ApprovalStatus.PENDING).count()

        flight_counts = {choice: 0 for choice, _ in Flight.Status.choices}
        for row in Flight.objects.values("status").annotate(count=Count("id")):
            flight_counts[row["status"]] = row["count"]

        seat_agg = Flight.objects.aggregate(
            total_seats=Sum("total_seats"),
            available_seats=Sum("available_seats"),
        )
        total_seats = seat_agg["total_seats"] or 0
        available_seats = seat_agg["available_seats"] or 0
        occupancy_pct = (
            round(((total_seats - available_seats) / total_seats) * 100.0, 1)
            if total_seats > 0
            else 0.0
        )

        top_routes_qs = (
            Booking.objects.filter(payment_status=Booking.PaymentStatus.COMPLETED)
            .values(
                "flight__origin_airport",
                "flight__destination_airport",
                "flight__origin_city",
                "flight__destination_city",
            )
            .annotate(
                bookings_count=Count("id"),
                seats_sold=Sum("seats_booked"),
                revenue=Sum("total_price"),
            )
            .order_by("-bookings_count", "-seats_sold")[:5]
        )
        top_routes = [
            {
                "route": f"{row['flight__origin_airport']} → {row['flight__destination_airport']}",
                "origin_airport": row["flight__origin_airport"],
                "destination_airport": row["flight__destination_airport"],
                "origin_city": row["flight__origin_city"],
                "destination_city": row["flight__destination_city"],
                "bookings_count": row["bookings_count"],
                "seats_sold": row["seats_sold"] or 0,
                "revenue": f"{(row['revenue'] or Decimal('0.00')):.2f}",
            }
            for row in top_routes_qs
        ]

        return Response(
            {
                "total_bookings": booking_agg["total_bookings"] or 0,
                "total_revenue": f"{(booking_agg['total_revenue'] or Decimal('0.00')):.2f}",
                "bookings_by_payment_status": payment_counts,
                "pending_users_count": pending_users_count,
                "flights_by_status": flight_counts,
                "average_seat_occupancy_percent": occupancy_pct,
                "top_routes": top_routes,
            },
            status=status.HTTP_200_OK,
        )
