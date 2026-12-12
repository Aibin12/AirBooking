from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import User


class ApprovedJWTAuthentication(JWTAuthentication):
    """JWT authentication that enforces current user approval status on every request."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if user.approval_status == User.ApprovalStatus.PENDING:
            raise AuthenticationFailed(
                "Your account is awaiting admin approval.",
                code="account_pending",
            )
        if user.approval_status == User.ApprovalStatus.REJECTED:
            raise AuthenticationFailed(
                "Your account has been rejected.",
                code="account_rejected",
            )
        if not user.is_approved:
            raise AuthenticationFailed(
                "Your account is not approved.",
                code="account_not_approved",
            )
        return user
