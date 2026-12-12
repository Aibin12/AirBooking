from django.urls import path

from .views import AdminFlightDetailView, AdminFlightListCreateView, AdminFlightStatusUpdateView

urlpatterns = [
    path("", AdminFlightListCreateView.as_view(), name="admin-flights-list-create"),
    path("<int:pk>/", AdminFlightDetailView.as_view(), name="admin-flights-detail"),
    path("<int:pk>/status/", AdminFlightStatusUpdateView.as_view(), name="admin-flights-status"),
]
