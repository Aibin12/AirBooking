from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.bookings.models import Booking
from apps.flights.models import Flight

User = get_user_model()

AIRPORTS = {
    "COK": "Kochi",
    "BOM": "Mumbai",
    "DEL": "Delhi",
    "BLR": "Bengaluru",
    "DXB": "Dubai",
    "SIN": "Singapore",
    "LHR": "London",
    "JFK": "New York",
}

ROUTES = [
    ("COK", "DXB", "Emirates", "EK", 4, Decimal("21500.00"), "UAE531", "896123"),
    ("COK", "BOM", "IndiGo", "6E", 2, Decimal("6800.00"), "", ""),
    ("COK", "BLR", "Air India", "AI", 1, Decimal("5400.00"), "", ""),
    ("COK", "SIN", "Singapore Airlines", "SQ", 5, Decimal("25900.00"), "SIA409", "76cc12"),
    ("BOM", "DEL", "IndiGo", "6E", 2, Decimal("7600.00"), "", ""),
    ("BOM", "DXB", "Emirates", "EK", 3, Decimal("19800.00"), "UAE501", "896456"),
    ("BOM", "LHR", "British Airways", "BA", 9, Decimal("56500.00"), "BAW138", "4009c1"),
    ("DEL", "LHR", "Air India", "AI", 9, Decimal("53200.00"), "AIC111", "800abc"),
    ("DEL", "JFK", "Air India", "AI", 15, Decimal("76500.00"), "AIC101", "800def"),
    ("DEL", "SIN", "Singapore Airlines", "SQ", 6, Decimal("28400.00"), "", ""),
    ("BLR", "DEL", "IndiGo", "6E", 3, Decimal("8900.00"), "", ""),
    ("BLR", "DXB", "Emirates", "EK", 4, Decimal("22800.00"), "", ""),
    ("BLR", "SIN", "AirBooking Express", "AB", 5, Decimal("24500.00"), "", ""),
    ("DXB", "LHR", "Emirates", "EK", 7, Decimal("45000.00"), "UAE003", "896789"),
    ("DXB", "JFK", "Emirates", "EK", 14, Decimal("74000.00"), "", ""),
    ("SIN", "LHR", "Singapore Airlines", "SQ", 13, Decimal("65800.00"), "", ""),
    ("LHR", "JFK", "British Airways", "BA", 8, Decimal("49200.00"), "BAW117", "400a22"),
    ("BOM", "BLR", "AirBooking Express", "AB", 2, Decimal("6400.00"), "", ""),
]


class Command(BaseCommand):
    help = "Seed realistic AirBooking users, 36 flights across 14 days, and sample bookings (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete existing bookings, flights, and seeded users before re-seeding.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if options["reset"]:
            Booking.objects.all().delete()
            Flight.objects.all().delete()
            User.objects.all().delete()
            self.stdout.write(self.style.WARNING("Reset existing AirBooking data."))

        admin, admin_created = User.objects.get_or_create(
            email="admin@airbooking.com",
            defaults={
                "first_name": "Admin",
                "last_name": "User",
                "is_staff": True,
                "is_superuser": True,
                "approval_status": User.ApprovalStatus.APPROVED,
            },
        )
        if admin_created:
            admin.set_password("Admin@12345")
            admin.save()

        demo, demo_created = User.objects.get_or_create(
            email="demo@airbooking.com",
            defaults={
                "first_name": "Demo",
                "last_name": "Traveler",
                "phone": "+1 555 010 2020",
                "approval_status": User.ApprovalStatus.APPROVED,
            },
        )
        if demo_created:
            demo.set_password("Demo@12345")
            demo.save()

        pending_specs = [
            ("priya.nair@example.com", "Priya", "Nair", "+91 98470 11223"),
            ("rahul.menon@example.com", "Rahul", "Menon", "+91 98470 44556"),
        ]
        for email, first, last, phone in pending_specs:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "first_name": first,
                    "last_name": last,
                    "phone": phone,
                    "approval_status": User.ApprovalStatus.PENDING,
                },
            )
            if created:
                user.set_password("Pending@12345")
                user.save()

        now = timezone.now().replace(minute=0, second=0, microsecond=0)
        flights_created = 0
        seeded_flights = []

        # Create 36 flights across the next 14 days (2 waves across the 18 routes)
        for wave in range(2):
            for idx, (orig, dest, airline, prefix, dur_hours, base_price, callsign, icao24) in enumerate(ROUTES):
                seq_num = 100 + wave * 200 + idx * 3
                flight_number = f"{prefix}{seq_num}"
                day_offset = 1 + ((idx + wave * 7) % 13)
                dep_hour = (6 + (idx * 2 + wave * 5)) % 22
                dep_time = now + timedelta(days=day_offset, hours=dep_hour)
                arr_time = dep_time + timedelta(hours=dur_hours, minutes=30 if idx % 2 else 0)

                total_seats = 150 if dur_hours >= 6 else 120
                available_seats = max(12, total_seats - ((idx * 7 + wave * 11) % 60))
                flight_status = Flight.Status.ON_TIME
                delay_minutes = None

                # Special realistic statuses & nearly sold-out inventory
                if wave == 0 and idx == 0:
                    available_seats = 3  # Nearly sold-out flight
                elif wave == 0 and idx == 4:
                    flight_status = Flight.Status.DELAYED
                    delay_minutes = 35
                elif wave == 0 and idx == 9:
                    flight_status = Flight.Status.CANCELLED
                elif wave == 1 and idx == 2:
                    flight_status = Flight.Status.BOARDING
                elif wave == 1 and idx == 6:
                    flight_status = Flight.Status.DELAYED
                    delay_minutes = 20

                price = base_price + Decimal(wave * 1500)

                flight, created = Flight.objects.get_or_create(
                    flight_number=flight_number,
                    origin_airport=orig,
                    destination_airport=dest,
                    defaults={
                        "airline": airline,
                        "origin_city": AIRPORTS[orig],
                        "destination_city": AIRPORTS[dest],
                        "departure_time": dep_time,
                        "arrival_time": arr_time,
                        "price": price,
                        "total_seats": total_seats,
                        "available_seats": available_seats,
                        "status": flight_status,
                        "delay_minutes": delay_minutes,
                        "callsign": callsign,
                        "icao24": icao24,
                    },
                )
                if created:
                    flights_created += 1
                seeded_flights.append(flight)

        bookings_created = 0
        if not Booking.objects.filter(user=demo).exists() and len(seeded_flights) >= 5:
            sample_targets = [
                (seeded_flights[0], 1, "4242"),
                (seeded_flights[4], 2, "1111"),
                (seeded_flights[6], 1, "8888"),
            ]
            for flight, seats, last4 in sample_targets:
                if flight.status in Flight.BOOKABLE_STATUSES and flight.available_seats >= seats:
                    flight.available_seats -= seats
                    flight.save(update_fields=["available_seats"])
                    Booking.objects.create(
                        user=demo,
                        flight=flight,
                        seats_booked=seats,
                        total_price=flight.price * seats,
                        payment_status=Booking.PaymentStatus.COMPLETED,
                        payment_last4=last4,
                    )
                    bookings_created += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seed complete: {User.objects.count()} users, {Flight.objects.count()} flights "
                f"({flights_created} new), {Booking.objects.count()} bookings ({bookings_created} new)."
            )
        )
