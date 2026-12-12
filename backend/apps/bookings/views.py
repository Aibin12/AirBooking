from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.response import Response

from apps.core.permissions import IsApprovedUser
from .models import Booking
from .serializers import BookingCreateSerializer, BookingSerializer
from .services import create_booking


class BookingListCreateView(generics.ListCreateAPIView):
    """List the requesting user's bookings or create a new atomic booking."""

    permission_classes = (IsApprovedUser,)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return BookingCreateSerializer
        return BookingSerializer

    def get_queryset(self):
        qs = Booking.objects.filter(user=self.request.user).select_related("flight").order_by("-created_at")
        upcoming = self.request.query_params.get("upcoming", "").strip().lower()
        now = timezone.now()
        if upcoming in ("true", "1", "yes"):
            qs = qs.filter(flight__departure_time__gt=now)
        elif upcoming in ("false", "0", "no"):
            qs = qs.filter(flight__departure_time__lte=now)
        return qs

    @extend_schema(
        tags=["Bookings"],
        summary="List authenticated user's bookings",
        parameters=[
            OpenApiParameter(name="upcoming", type=bool, required=False, description="Filter by upcoming or past departures"),
        ],
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        request=BookingCreateSerializer,
        responses={201: BookingSerializer},
        tags=["Bookings"],
        summary="Book seats on a flight with atomic inventory deduction & simulated payment",
    )
    def post(self, request, *args, **kwargs):
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = create_booking(
            user=request.user,
            flight_id=serializer.validated_data["flight"],
            seats_booked=serializer.validated_data["seats_booked"],
            payment_data=serializer.validated_data["payment"],
        )
        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)


class BookingDetailView(generics.RetrieveAPIView):
    """Retrieve a single booking belonging to the requesting user (404 for others)."""

    permission_classes = (IsApprovedUser,)
    serializer_class = BookingSerializer

    def get_object(self):
        return get_object_or_404(
            Booking.objects.select_related("flight"),
            pk=self.kwargs["pk"],
            user=self.request.user,
        )

    @extend_schema(tags=["Bookings"], summary="Get booking details (owner-only)")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)
