from rest_framework.permissions import BasePermission


class IsApprovedUser(BasePermission):
    """Allow access only to authenticated users whose account is Approved."""

    message = "Your account is not approved."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and getattr(user, "is_approved", False))


class IsAdminRole(BasePermission):
    """Allow access only to approved staff/admin users."""

    message = "Admin privileges are required."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and getattr(user, "is_admin_role", False))
