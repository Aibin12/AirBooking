import logging

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsAdminRole, IsApprovedUser
from .filters import FlightSearchParamSerializer, filter_flights_queryset
from .live_status import get_live_flight_status
from .models import Flight
from .serializers import (
    AdminFlightWriteSerializer,
    FlightSerializer,
    FlightStatusUpdateSerializer,
    LiveFlightStatusSerializer,
)

logger = logging.getLogger(__name__)


class FlightHasBookingsException(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Cannot delete a flight that has existing bookings."
    default_code = "flight_has_bookings"


class FlightSearchView(generics.ListAPIView):
    """Search upcoming flights with validated query filters and pagination."""

    permission_classes = (IsApprovedUser,)
    serializer_class = FlightSerializer

    def get_queryset(self):
        param_serializer = FlightSearchParamSerializer(data=self.request.query_params)
        param_serializer.is_valid(raise_exception=True)
        return filter_flights_queryset(param_serializer.validated_data)

    @extend_schema(
        tags=["Flights"],
        summary="Search upcoming flights",
        parameters=[
            OpenApiParameter(name="origin", type=str, required=False, description="3-letter origin IATA code"),
            OpenApiParameter(name="destination", type=str, required=False, description="3-letter destination IATA code"),
            OpenApiParameter(name="airport", type=str, required=False, description="3-letter IATA matching origin or destination"),
            OpenApiParameter(name="date", type=str, required=False, description="Departure date (YYYY-MM-DD)"),
            OpenApiParameter(name="available_only", type=bool, required=False, description="Only bookable flights with seats > 0"),
            OpenApiParameter(name="min_seats", type=int, required=False, description="Minimum available seats"),
            OpenApiParameter(name="ordering", type=str, required=False, description="price, -price, departure_time, or -departure_time"),
        ],
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class FlightDetailView(generics.RetrieveAPIView):
    """Retrieve details for a specific flight."""

    permission_classes = (IsApprovedUser,)
    serializer_class = FlightSerializer
    queryset = Flight.objects.all()

    @extend_schema(tags=["Flights"], summary="Get flight details")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class FlightLiveStatusView(APIView):
    """Return live or gracefully mocked flight telemetry/status."""

    permission_classes = (IsApprovedUser,)

    @extend_schema(
        responses={200: LiveFlightStatusSerializer},
        tags=["Flights"],
        summary="Get live flight status (AirLabs / OpenSky / deterministic mock fallback)",
    )
    def get(self, request, pk: int):
        flight = get_object_or_404(Flight, pk=pk)
        payload = get_live_flight_status(flight)
        return Response(payload, status=status.HTTP_200_OK)


class AdminFlightListCreateView(generics.ListCreateAPIView):
    """Admin endpoint to list all flights or create a new flight."""

    permission_classes = (IsAdminRole,)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return AdminFlightWriteSerializer
        return FlightSerializer

    def get_queryset(self):
        qs = Flight.objects.all().order_by("-departure_time")
        status_param = self.request.query_params.get("status", "").strip()
        search_param = self.request.query_params.get("search", "").strip()
        if status_param:
            qs = qs.filter(status__iexact=status_param)
        if search_param:
            qs = qs.filter(
                Q(flight_number__icontains=search_param)
                | Q(airline__icontains=search_param)
                | Q(origin_airport__icontains=search_param)
                | Q(destination_airport__icontains=search_param)
                | Q(origin_city__icontains=search_param)
                | Q(destination_city__icontains=search_param)
            )
        return qs

    @extend_schema(tags=["Admin - Flights"], summary="List all flights (admin)")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        request=AdminFlightWriteSerializer,
        responses={201: FlightSerializer},
        tags=["Admin - Flights"],
        summary="Create a new flight",
    )
    def post(self, request, *args, **kwargs):
        serializer = AdminFlightWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        flight = serializer.save()
        logger.info("Admin %s created flight %s (id=%s)", request.user.email, flight.flight_number, flight.id)
        return Response(FlightSerializer(flight).data, status=status.HTTP_201_CREATED)


class AdminFlightDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Admin endpoint to retrieve, update, or delete a flight."""

    permission_classes = (IsAdminRole,)
    queryset = Flight.objects.all()

    def get_serializer_class(self):
        if self.request.method in ("PUT", "PATCH"):
            return AdminFlightWriteSerializer
        return FlightSerializer

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = AdminFlightWriteSerializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        flight = serializer.save()
        logger.info("Admin %s updated flight %s (id=%s)", request.user.email, flight.flight_number, flight.id)
        return Response(FlightSerializer(flight).data, status=status.HTTP_200_OK)

    def perform_destroy(self, instance: Flight):
        if instance.bookings.exists():
            raise FlightHasBookingsException()
        logger.info("Admin %s deleted flight %s (id=%s)", self.request.user.email, instance.flight_number, instance.id)
        instance.delete()

    @extend_schema(tags=["Admin - Flights"], summary="Get flight (admin)")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(tags=["Admin - Flights"], summary="Replace flight (admin)")
    def put(self, request, *args, **kwargs):
        return super().put(request, *args, **kwargs)

    @extend_schema(tags=["Admin - Flights"], summary="Update flight (admin)")
    def patch(self, request, *args, **kwargs):
        return super().patch(request, *args, **kwargs)

    @extend_schema(tags=["Admin - Flights"], summary="Delete flight (409 if bookings exist)")
    def delete(self, request, *args, **kwargs):
        return super().delete(request, *args, **kwargs)


class AdminFlightStatusUpdateView(APIView):
    """Admin endpoint to update flight operational status and delay minutes."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        request=FlightStatusUpdateSerializer,
        responses={200: FlightSerializer},
        tags=["Admin - Flights"],
        summary="Update flight operational status",
    )
    def put(self, request, pk: int):
        flight = get_object_or_404(Flight, pk=pk)
        serializer = FlightStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        flight.status = serializer.validated_data["status"]
        flight.delay_minutes = serializer.validated_data.get("delay_minutes")
        flight.status_updated_at = timezone.now()
        flight.save(update_fields=["status", "delay_minutes", "status_updated_at", "updated_at"])

        logger.info(
            "Admin %s updated status of flight %s (id=%s) to %s",
            request.user.email,
            flight.flight_number,
            flight.id,
            flight.status,
        )
        return Response(FlightSerializer(flight).data, status=status.HTTP_200_OK)
