from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.flights.models import Flight
from .models import Booking

User = get_user_model()

VALID_CARD = {
    "card_holder": "Jane Doe",
    "card_number": "4111111111114242",
    "expiry": "12/29",
    "cvv": "123",
}

DECLINED_CARD = {
    "card_holder": "Jane Doe",
    "card_number": "4111111111110000",
    "expiry": "12/29",
    "cvv": "123",
}


class BookingModelConstraintTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="traveler@example.com", password="Str0ng!Password")
        now = timezone.now()
        self.flight = Flight.objects.create(
            flight_number="AB202",
            airline="AirBooking Express",
            origin_airport="DEL",
            destination_airport="BLR",
            origin_city="Delhi",
            destination_city="Bengaluru",
            departure_time=now + timedelta(days=2),
            arrival_time=now + timedelta(days=2, hours=3),
            price=Decimal("5000.00"),
            total_seats=120,
            available_seats=120,
        )

    def test_booking_generates_reference_and_defaults(self):
        booking = Booking.objects.create(
            user=self.user,
            flight=self.flight,
            seats_booked=2,
            total_price=Decimal("10000.00"),
            payment_last4="4242",
        )
        self.assertRegex(booking.booking_reference, r"^AB-[A-Z0-9]{6}$")
        self.assertEqual(booking.payment_status, Booking.PaymentStatus.PENDING)

    def test_seats_booked_bounds_enforced(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Booking.objects.create(
                    user=self.user,
                    flight=self.flight,
                    seats_booked=0,
                    total_price=Decimal("0.00"),
                )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Booking.objects.create(
                    user=self.user,
                    flight=self.flight,
                    seats_booked=10,
                    total_price=Decimal("50000.00"),
                )


class BookingAndStatsApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.now = timezone.now()
        self.admin = User.objects.create_superuser(email="admin@airbooking.com", password="Admin@12345")
        self.user_a = User.objects.create_user(
            email="alice@airbooking.com",
            password="User@12345",
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.user_b = User.objects.create_user(
            email="bob@airbooking.com",
            password="User@12345",
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.pending_user = User.objects.create_user(
            email="pending@airbooking.com",
            password="User@12345",
        )

        self.client_a = self._auth_client("alice@airbooking.com", "User@12345")
        self.client_b = self._auth_client("bob@airbooking.com", "User@12345")
        self.admin_client = self._auth_client("admin@airbooking.com", "Admin@12345")

        self.flight = Flight.objects.create(
            flight_number="AB505",
            airline="AirBooking",
            origin_airport="COK",
            destination_airport="DXB",
            origin_city="Kochi",
            destination_city="Dubai",
            departure_time=self.now + timedelta(days=5),
            arrival_time=self.now + timedelta(days=5, hours=4),
            price=Decimal("15000.00"),
            total_seats=10,
            available_seats=3,
        )
        self.cancelled_flight = Flight.objects.create(
            flight_number="AB506",
            airline="AirBooking",
            origin_airport="BOM",
            destination_airport="LHR",
            origin_city="Mumbai",
            destination_city="London",
            departure_time=self.now + timedelta(days=6),
            arrival_time=self.now + timedelta(days=6, hours=9),
            price=Decimal("45000.00"),
            total_seats=100,
            available_seats=100,
            status=Flight.Status.CANCELLED,
        )

    def _auth_client(self, email: str, password: str) -> APIClient:
        c = APIClient()
        resp = c.post(reverse("auth-login"), {"email": email, "password": password}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
        return c

    def test_booking_success_computes_price_and_deducts_seats(self):
        resp = self.client_a.post(
            reverse("booking-list-create"),
            {
                "flight": self.flight.id,
                "seats_booked": 2,
                "total_price": "1.00",  # ignored; server computes
                "payment": VALID_CARD,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data["payment_status"], "Completed")
        self.assertEqual(resp.data["payment_last4"], "4242")
        self.assertEqual(Decimal(resp.data["total_price"]), Decimal("30000.00"))
        self.assertRegex(resp.data["booking_reference"], r"^AB-[A-Z0-9]{6}$")

        self.flight.refresh_from_db()
        self.assertEqual(self.flight.available_seats, 1)

    def test_sequential_double_book_last_seat_prevents_overbooking(self):
        # Leave 1 seat remaining
        self.flight.available_seats = 1
        self.flight.save(update_fields=["available_seats"])

        first = self.client_a.post(
            reverse("booking-list-create"),
            {"flight": self.flight.id, "seats_booked": 1, "payment": VALID_CARD},
            format="json",
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        second = self.client_b.post(
            reverse("booking-list-create"),
            {"flight": self.flight.id, "seats_booked": 1, "payment": VALID_CARD},
            format="json",
        )
        self.assertEqual(second.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(second.data["code"], "insufficient_seats")

        self.flight.refresh_from_db()
        self.assertEqual(self.flight.available_seats, 0)

    def test_cancelled_flight_rejected(self):
        resp = self.client_a.post(
            reverse("booking-list-create"),
            {"flight": self.cancelled_flight.id, "seats_booked": 1, "payment": VALID_CARD},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(resp.data["code"], "flight_unavailable")

    def test_payment_decline_restores_seats_and_persists_failed_audit(self):
        initial_seats = self.flight.available_seats
        resp = self.client_a.post(
            reverse("booking-list-create"),
            {"flight": self.flight.id, "seats_booked": 2, "payment": DECLINED_CARD},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_402_PAYMENT_REQUIRED)
        self.assertEqual(resp.data["code"], "payment_failed")

        self.flight.refresh_from_db()
        self.assertEqual(self.flight.available_seats, initial_seats)

        failed_booking = Booking.objects.filter(user=self.user_a, payment_status=Booking.PaymentStatus.FAILED).first()
        self.assertIsNotNone(failed_booking)
        self.assertEqual(failed_booking.payment_last4, "0000")

    def test_booking_ownership_isolation(self):
        create_resp = self.client_a.post(
            reverse("booking-list-create"),
            {"flight": self.flight.id, "seats_booked": 1, "payment": VALID_CARD},
            format="json",
        )
        booking_id = create_resp.data["id"]

        # User B list is empty
        b_list = self.client_b.get(reverse("booking-list-create"))
        self.assertEqual(b_list.status_code, status.HTTP_200_OK)
        self.assertEqual(b_list.data["count"], 0)

        # User B detail returns 404 (not 403)
        b_detail = self.client_b.get(reverse("booking-detail", kwargs={"pk": booking_id}))
        self.assertEqual(b_detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_admin_stats_aggregates_and_permissions(self):
        # Normal user gets 403
        self.assertEqual(self.client_a.get(reverse("admin-stats")).status_code, status.HTTP_403_FORBIDDEN)

        # Create one completed booking and one failed booking
        self.client_a.post(
            reverse("booking-list-create"),
            {"flight": self.flight.id, "seats_booked": 2, "payment": VALID_CARD},
            format="json",
        )
        self.client_b.post(
            reverse("booking-list-create"),
            {"flight": self.flight.id, "seats_booked": 1, "payment": DECLINED_CARD},
            format="json",
        )

        stats_resp = self.admin_client.get(reverse("admin-stats"))
        self.assertEqual(stats_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_resp.data["total_bookings"], 2)
        self.assertEqual(Decimal(stats_resp.data["total_revenue"]), Decimal("30000.00"))
        self.assertEqual(stats_resp.data["bookings_by_payment_status"]["Completed"], 1)
        self.assertEqual(stats_resp.data["bookings_by_payment_status"]["Failed"], 1)
        self.assertEqual(stats_resp.data["pending_users_count"], 1)
        self.assertEqual(len(stats_resp.data["top_routes"]), 1)
        self.assertEqual(stats_resp.data["top_routes"][0]["route"], "COK → DXB")
