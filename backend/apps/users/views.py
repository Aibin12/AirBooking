import logging

from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.core.permissions import IsAdminRole, IsApprovedUser
from .serializers import (
    ApprovedTokenRefreshSerializer,
    CustomTokenObtainPairSerializer,
    RegisterSerializer,
    RejectUserSerializer,
    UserSerializer,
)
from .tasks import dispatch_task_safely, send_account_approved_email, send_account_rejected_email

logger = logging.getLogger(__name__)
User = get_user_model()


class RegisterView(APIView):
    """Public registration endpoint. Creates a Pending user and issues no JWT tokens."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_scope = "auth_register"

    @extend_schema(
        request=RegisterSerializer,
        responses={201: UserSerializer},
        tags=["Auth"],
        summary="Register a new traveler account (Pending admin approval)",
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        logger.info("Registered new user %s (id=%s) with status=%s", user.email, user.id, user.approval_status)
        return Response(
            {
                "detail": "Registration successful. Your account is awaiting admin approval.",
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    """Issue JWT access and refresh tokens only to Approved users."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    serializer_class = CustomTokenObtainPairSerializer
    throttle_scope = "auth_login"

    @extend_schema(
        tags=["Auth"],
        summary="Authenticate an Approved user and obtain JWT tokens",
    )
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


class ApprovedTokenRefreshView(TokenRefreshView):
    """Refresh JWT access token while re-verifying user approval status."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    serializer_class = ApprovedTokenRefreshSerializer

    @extend_schema(
        tags=["Auth"],
        summary="Refresh access token (blocks non-approved users)",
    )
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


class MeView(APIView):
    """Return the currently authenticated, approved user's profile."""

    permission_classes = (IsApprovedUser,)

    @extend_schema(
        responses={200: UserSerializer},
        tags=["Auth"],
        summary="Get current authenticated user profile",
    )
    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class AdminPendingUsersListView(generics.ListAPIView):
    """List all users awaiting admin approval."""

    permission_classes = (IsAdminRole,)
    serializer_class = UserSerializer

    def get_queryset(self):
        return User.objects.filter(approval_status=User.ApprovalStatus.PENDING).order_by("-date_joined")

    @extend_schema(tags=["Admin - Users"], summary="List pending user registrations")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class AdminAllUsersListView(generics.ListAPIView):
    """List all users with optional status and search filters."""

    permission_classes = (IsAdminRole,)
    serializer_class = UserSerializer

    def get_queryset(self):
        qs = User.objects.all().order_by("-date_joined")
        status_param = self.request.query_params.get("status", "").strip()
        search_param = self.request.query_params.get("search", "").strip()

        if status_param:
            qs = qs.filter(approval_status__iexact=status_param)
        if search_param:
            from django.db.models import Q

            qs = qs.filter(
                Q(email__icontains=search_param)
                | Q(first_name__icontains=search_param)
                | Q(last_name__icontains=search_param)
            )
        return qs

    @extend_schema(
        tags=["Admin - Users"],
        summary="List all users with optional status/search filters",
        parameters=[
            OpenApiParameter(name="status", type=str, required=False, description="Pending, Approved, or Rejected"),
            OpenApiParameter(name="search", type=str, required=False, description="Filter by email or name"),
        ],
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class AdminApproveUserView(APIView):
    """Idempotently approve a user account and queue activation email."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        request=None,
        responses={200: UserSerializer},
        tags=["Admin - Users"],
        summary="Approve a user account",
    )
    def post(self, request, pk: int):
        user = get_object_or_404(User, pk=pk)
        was_approved = user.approval_status == User.ApprovalStatus.APPROVED

        if not was_approved:
            with transaction.atomic():
                user.approval_status = User.ApprovalStatus.APPROVED
                user.rejection_reason = ""
                user.save(update_fields=["approval_status", "rejection_reason"])
                user_id = user.id
                transaction.on_commit(lambda: dispatch_task_safely(send_account_approved_email, user_id))
            logger.info("Admin %s approved user %s (id=%s)", request.user.email, user.email, user.id)

        return Response(
            {
                "detail": "User account approved." if not was_approved else "User account is already approved.",
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminRejectUserView(APIView):
    """Reject a user account with an optional reason and queue notification email."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        request=RejectUserSerializer,
        responses={200: UserSerializer},
        tags=["Admin - Users"],
        summary="Reject a user account",
    )
    def post(self, request, pk: int):
        user = get_object_or_404(User, pk=pk)
        serializer = RejectUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get("reason", "").strip()

        with transaction.atomic():
            user.approval_status = User.ApprovalStatus.REJECTED
            user.rejection_reason = reason
            user.save(update_fields=["approval_status", "rejection_reason"])
            user_id = user.id
            transaction.on_commit(lambda: dispatch_task_safely(send_account_rejected_email, user_id, reason))

        logger.info("Admin %s rejected user %s (id=%s)", request.user.email, user.email, user.id)
        return Response(
            {
                "detail": "User account rejected.",
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
