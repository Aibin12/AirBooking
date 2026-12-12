from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

User = get_user_model()


class UserModelTests(TestCase):
    def test_create_user_defaults_to_pending_and_normalizes_email(self):
        user = User.objects.create_user(email="Jane.Doe@Example.COM", password="Str0ng!Password")
        self.assertEqual(user.email, "jane.doe@example.com")
        self.assertEqual(user.approval_status, User.ApprovalStatus.PENDING)
        self.assertFalse(user.is_approved)
        self.assertFalse(user.is_admin_role)

    def test_create_superuser_is_auto_approved_and_admin_role(self):
        admin = User.objects.create_superuser(email="Admin@AirBooking.com", password="Str0ng!Password")
        self.assertEqual(admin.email, "admin@airbooking.com")
        self.assertEqual(admin.approval_status, User.ApprovalStatus.APPROVED)
        self.assertTrue(admin.is_approved)
        self.assertTrue(admin.is_admin_role)


class AuthAndApprovalFlowTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.admin = User.objects.create_superuser(email="admin@airbooking.com", password="Admin@12345")
        self.register_url = reverse("auth-register")
        self.login_url = reverse("auth-login")
        self.refresh_url = reverse("auth-token-refresh")
        self.me_url = reverse("auth-me")

    def _auth_client(self, email: str, password: str) -> APIClient:
        resp = self.client.post(self.login_url, {"email": email, "password": password}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
        return client

    def test_register_creates_pending_user_without_tokens(self):
        payload = {
            "email": "Jane@Example.com",
            "first_name": "Jane",
            "last_name": "Doe",
            "password": "Str0ng!Password123",
            "password_confirm": "Str0ng!Password123",
        }
        resp = self.client.post(self.register_url, payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertNotIn("access", resp.data)
        self.assertNotIn("refresh", resp.data)
        self.assertEqual(resp.data["user"]["email"], "jane@example.com")
        self.assertEqual(resp.data["user"]["approval_status"], "Pending")

    def test_register_validation_error_envelope(self):
        payload = {
            "email": "bad@example.com",
            "password": "short",
            "password_confirm": "mismatch",
        }
        resp = self.client.post(self.register_url, payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("detail", resp.data)
        self.assertIn("code", resp.data)
        self.assertIn("errors", resp.data)
        self.assertIn("password_confirm", resp.data["errors"])

    def test_pending_and_wrong_credentials_login_blocked(self):
        User.objects.create_user(email="pending@example.com", password="Str0ng!Password123")

        bad_resp = self.client.post(
            self.login_url, {"email": "pending@example.com", "password": "wrong"}, format="json"
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_401_UNAUTHORIZED)

        pending_resp = self.client.post(
            self.login_url, {"email": "pending@example.com", "password": "Str0ng!Password123"}, format="json"
        )
        self.assertEqual(pending_resp.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(pending_resp.data["code"], "account_pending")
        self.assertEqual(pending_resp.data["detail"], "Your account is awaiting admin approval.")

    def test_approve_sends_email_and_enables_login(self):
        user = User.objects.create_user(
            email="traveler@example.com", first_name="Alex", password="Str0ng!Password123"
        )
        admin_client = self._auth_client("admin@airbooking.com", "Admin@12345")

        pending_list = admin_client.get(reverse("admin-users-pending"))
        self.assertEqual(pending_list.status_code, status.HTTP_200_OK)
        self.assertEqual(pending_list.data["count"], 1)

        with self.captureOnCommitCallbacks(execute=True):
            approve_resp = admin_client.post(reverse("admin-users-approve", kwargs={"pk": user.id}))
        self.assertEqual(approve_resp.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertEqual(user.approval_status, User.ApprovalStatus.APPROVED)

        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["traveler@example.com"])
        self.assertIn("active", mail.outbox[0].subject.lower())
        self.assertIn("/login", mail.outbox[0].body)

        # Idempotent second call does not send another email
        with self.captureOnCommitCallbacks(execute=True):
            second_resp = admin_client.post(reverse("admin-users-approve", kwargs={"pk": user.id}))
        self.assertEqual(second_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

        login_resp = self.client.post(
            self.login_url, {"email": "traveler@example.com", "password": "Str0ng!Password123"}, format="json"
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_resp.data)
        self.assertIn("refresh", login_resp.data)
        self.assertEqual(login_resp.data["user"]["email"], "traveler@example.com")

    def test_rejected_user_loses_access_immediately_and_cannot_refresh(self):
        user = User.objects.create_user(
            email="traveler2@example.com",
            password="Str0ng!Password123",
            approval_status=User.ApprovalStatus.APPROVED,
        )
        login_resp = self.client.post(
            self.login_url, {"email": "traveler2@example.com", "password": "Str0ng!Password123"}, format="json"
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        access_token = login_resp.data["access"]
        refresh_token = login_resp.data["refresh"]

        # Reject user via admin endpoint
        admin_client = self._auth_client("admin@airbooking.com", "Admin@12345")
        with self.captureOnCommitCallbacks(execute=True):
            reject_resp = admin_client.post(
                reverse("admin-users-reject", kwargs={"pk": user.id}),
                {"reason": "Incomplete details"},
                format="json",
            )
        self.assertEqual(reject_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

        # Existing access token immediately blocked on /api/auth/me/
        user_client = APIClient()
        user_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")
        me_resp = user_client.get(self.me_url)
        self.assertEqual(me_resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(me_resp.data["code"], "account_rejected")

        # Refresh token also blocked
        refresh_resp = self.client.post(self.refresh_url, {"refresh": refresh_token}, format="json")
        self.assertEqual(refresh_resp.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(refresh_resp.data["code"], "account_rejected")

        # Subsequent login blocked
        login_blocked = self.client.post(
            self.login_url, {"email": "traveler2@example.com", "password": "Str0ng!Password123"}, format="json"
        )
        self.assertEqual(login_blocked.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(login_blocked.data["code"], "account_rejected")

    def test_non_admin_gets_403_on_admin_endpoints(self):
        User.objects.create_user(
            email="normal@example.com",
            password="Str0ng!Password123",
            approval_status=User.ApprovalStatus.APPROVED,
        )
        other = User.objects.create_user(email="other@example.com", password="Str0ng!Password123")
        normal_client = self._auth_client("normal@example.com", "Str0ng!Password123")

        self.assertEqual(normal_client.get(reverse("admin-users-pending")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(normal_client.get(reverse("admin-users-list")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            normal_client.post(reverse("admin-users-approve", kwargs={"pk": other.id})).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            normal_client.post(reverse("admin-users-reject", kwargs={"pk": other.id})).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    @patch("apps.users.tasks.send_account_approved_email.delay", side_effect=ConnectionError("Broker down"))
    def test_approval_succeeds_even_if_broker_is_unreachable(self, _mock_delay):
        user = User.objects.create_user(email="resilient@example.com", password="Str0ng!Password123")
        admin_client = self._auth_client("admin@airbooking.com", "Admin@12345")

        with self.captureOnCommitCallbacks(execute=True):
            resp = admin_client.post(reverse("admin-users-approve", kwargs={"pk": user.id}))

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertEqual(user.approval_status, User.ApprovalStatus.APPROVED)
