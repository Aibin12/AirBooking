from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from apps.bookings.models import Booking
from apps.flights.models import Flight

User = get_user_model()


class SeedDataCommandTests(TestCase):
    def test_seed_data_is_idempotent_and_supports_reset(self):
        out = StringIO()
        call_command("seed_data", stdout=out)
        self.assertEqual(User.objects.count(), 4)
        self.assertEqual(Flight.objects.count(), 36)
        self.assertGreaterEqual(Booking.objects.count(), 2)

        # Running a second time does not duplicate flights/users/bookings
        call_command("seed_data", stdout=out)
        self.assertEqual(User.objects.count(), 4)
        self.assertEqual(Flight.objects.count(), 36)

        # --reset cleanly wipes and recreates
        call_command("seed_data", "--reset", stdout=out)
        self.assertEqual(User.objects.count(), 4)
        self.assertEqual(Flight.objects.count(), 36)
