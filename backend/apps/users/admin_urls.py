from django.urls import path

from .views import (
    AdminAllUsersListView,
    AdminApproveUserView,
    AdminPendingUsersListView,
    AdminRejectUserView,
)

urlpatterns = [
    path("", AdminAllUsersListView.as_view(), name="admin-users-list"),
    path("pending/", AdminPendingUsersListView.as_view(), name="admin-users-pending"),
    path("<int:pk>/approve/", AdminApproveUserView.as_view(), name="admin-users-approve"),
    path("<int:pk>/reject/", AdminRejectUserView.as_view(), name="admin-users-reject"),
]
