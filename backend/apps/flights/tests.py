from datetime import timedelta
from decimal import Decimal
from unittest.mock import MagicMock, patch

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.bookings.models import Booking
from .models import Flight

User = get_user_model()


class FlightModelConstraintTests(TestCase):
    def setUp(self):
        self.now = timezone.now()

    def _base_kwargs(self, **overrides):
        data = {
            "flight_number": "ab101",
            "airline": "AirBooking Express",
            "origin_airport": "cok",
            "destination_airport": "bom",
            "origin_city": "Kochi",
            "destination_city": "Mumbai",
            "departure_time": self.now + timedelta(days=1),
            "arrival_time": self.now + timedelta(days=1, hours=2),
            "price": Decimal("4500.00"),
            "total_seats": 100,
            "available_seats": 50,
        }
        data.update(overrides)
        return data

    def test_iata_and_flight_number_normalized_uppercase(self):
        flight = Flight.objects.create(**self._base_kwargs())
        self.assertEqual(flight.origin_airport, "COK")
        self.assertEqual(flight.destination_airport, "BOM")
        self.assertEqual(flight.flight_number, "AB101")
        self.assertEqual(flight.status, Flight.Status.ON_TIME)

    def test_available_seats_cannot_exceed_total_seats(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Flight.objects.create(**self._base_kwargs(total_seats=50, available_seats=51))

    def test_negative_available_seats_rejected(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Flight.objects.create(**self._base_kwargs(available_seats=-1))

    def test_arrival_must_be_after_departure(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Flight.objects.create(**self._base_kwargs(arrival_time=self.now + timedelta(days=1)))

    def test_negative_price_rejected(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Flight.objects.create(**self._base_kwargs(price=Decimal("-10.00")))

    def test_origin_cannot_equal_destination(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Flight.objects.create(**self._base_kwargs(origin_airport="DEL", destination_airport="DEL"))


class FlightApiAndLiveStatusTests(TestCase):
    def setUp(self):
        cache.clear()
        self.now = timezone.now()
        self.admin = User.objects.create_superuser(email="admin@airbooking.com", password="Admin@12345")
        self.user = User.objects.create_user(
            email="user@airbooking.com",
            password="User@12345",
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.user_client = self._auth_client("user@airbooking.com", "User@12345")
        self.admin_client = self._auth_client("admin@airbooking.com", "Admin@12345")

        self.f1 = Flight.objects.create(
            flight_number="AB101",
            airline="AirBooking",
            origin_airport="COK",
            destination_airport="BOM",
            origin_city="Kochi",
            destination_city="Mumbai",
            departure_time=self.now + timedelta(days=2),
            arrival_time=self.now + timedelta(days=2, hours=2),
            price=Decimal("3200.00"),
            total_seats=100,
            available_seats=20,
            icao24="abc123",
            callsign="AB101",
        )
        self.f2 = Flight.objects.create(
            flight_number="AB102",
            airline="SkyJet",
            origin_airport="BOM",
            destination_airport="DEL",
            origin_city="Mumbai",
            destination_city="Delhi",
            departure_time=self.now + timedelta(days=3),
            arrival_time=self.now + timedelta(days=3, hours=2),
            price=Decimal("4800.00"),
            total_seats=80,
            available_seats=0,
        )
        self.past_flight = Flight.objects.create(
            flight_number="AB099",
            airline="AirBooking",
            origin_airport="COK",
            destination_airport="BOM",
            origin_city="Kochi",
            destination_city="Mumbai",
            departure_time=self.now - timedelta(days=1),
            arrival_time=self.now - timedelta(days=1) + timedelta(hours=2),
            price=Decimal("2500.00"),
            total_seats=50,
            available_seats=10,
        )

    def _auth_client(self, email: str, password: str) -> APIClient:
        c = APIClient()
        resp = c.post(reverse("auth-login"), {"email": email, "password": password}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
        return c

    def test_search_excludes_past_and_supports_filters(self):
        url = reverse("flight-search")
        resp = self.user_client.get(url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ids = [item["id"] for item in resp.data["results"]]
        self.assertIn(self.f1.id, ids)
        self.assertIn(self.f2.id, ids)
        self.assertNotIn(self.past_flight.id, ids)

        # Airport matches either origin or destination
        bom_resp = self.user_client.get(url, {"airport": "bom"})
        self.assertEqual(bom_resp.data["count"], 2)

        # available_only excludes sold-out f2
        avail_resp = self.user_client.get(url, {"available_only": "true"})
        self.assertEqual([item["id"] for item in avail_resp.data["results"]], [self.f1.id])

        # Date filter
        target_date = self.f1.departure_time.strftime("%Y-%m-%d")
        date_resp = self.user_client.get(url, {"date": target_date, "origin": "COK", "destination": "BOM"})
        self.assertEqual([item["id"] for item in date_resp.data["results"]], [self.f1.id])

    def test_search_invalid_params_return_400_with_field_errors(self):
        resp = self.user_client.get(reverse("flight-search"), {"origin": "INVALID", "date": "not-a-date"})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("origin", resp.data["errors"])
        self.assertIn("date", resp.data["errors"])

    def test_admin_flight_crud_status_update_and_delete_409_protection(self):
        # Non-admin blocked
        self.assertEqual(
            self.user_client.get(reverse("admin-flights-list-create")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Create flight
        create_resp = self.admin_client.post(
            reverse("admin-flights-list-create"),
            {
                "flight_number": "AB303",
                "airline": "IndiGo",
                "origin_airport": "BLR",
                "destination_airport": "SIN",
                "origin_city": "Bengaluru",
                "destination_city": "Singapore",
                "departure_time": (self.now + timedelta(days=4)).isoformat(),
                "arrival_time": (self.now + timedelta(days=4, hours=5)).isoformat(),
                "price": "12500.00",
                "total_seats": 180,
            },
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        created_id = create_resp.data["id"]
        self.assertEqual(create_resp.data["available_seats"], 180)

        # Update flight status
        status_resp = self.admin_client.put(
            reverse("admin-flights-status", kwargs={"pk": created_id}),
            {"status": "Delayed", "delay_minutes": 35},
            format="json",
        )
        self.assertEqual(status_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(status_resp.data["status"], "Delayed")
        self.assertEqual(status_resp.data["delay_minutes"], 35)

        # Delete without bookings succeeds
        del_ok = self.admin_client.delete(reverse("admin-flights-detail", kwargs={"pk": created_id}))
        self.assertEqual(del_ok.status_code, status.HTTP_204_NO_CONTENT)

        # Delete flight with bookings returns 409
        Booking.objects.create(
            user=self.user,
            flight=self.f1,
            seats_booked=1,
            total_price=self.f1.price,
            payment_status=Booking.PaymentStatus.COMPLETED,
            payment_last4="4242",
        )
        del_blocked = self.admin_client.delete(reverse("admin-flights-detail", kwargs={"pk": self.f1.id}))
        self.assertEqual(del_blocked.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(del_blocked.data["code"], "flight_has_bookings")

    @patch("apps.flights.live_status.requests.get", side_effect=requests.Timeout("Timed out"))
    def test_live_status_falls_back_to_mock_on_timeout(self, _mock_get):
        resp = self.user_client.get(reverse("flight-live-status", kwargs={"pk": self.f1.id}))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["source"], "mock")
        self.assertFalse(resp.data["is_live"])
        self.assertEqual(resp.data["status"], self.f1.status)

    @override_settings(AIRLABS_API_KEY="test-key")
    @patch("apps.flights.live_status.requests.get")
    def test_live_status_uses_airlabs_and_falls_back_on_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {
            "response": {
                "status": "en-route",
                "delayed": 15,
                "lat": 19.0896,
                "lng": 72.8656,
                "alt": 10200,
                "speed": 840,
            }
        }
        mock_get.return_value = mock_resp

        resp = self.user_client.get(reverse("flight-live-status", kwargs={"pk": self.f1.id}))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["source"], "airlabs")
        self.assertTrue(resp.data["is_live"])
        self.assertEqual(resp.data["status"], "Departed")
        self.assertEqual(resp.data["delay_minutes"], 15)

        # Clear cache and simulate AirLabs HTTP 500 -> never returns 5xx
        cache.clear()
        mock_get.side_effect = requests.HTTPError("500 upstream")
        fallback_resp = self.user_client.get(reverse("flight-live-status", kwargs={"pk": self.f1.id}))
        self.assertEqual(fallback_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(fallback_resp.data["source"], "mock")
