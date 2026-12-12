from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = (
        "booking_reference",
        "user",
        "flight",
        "seats_booked",
        "total_price",
        "payment_status",
        "payment_last4",
        "created_at",
    )
    list_filter = ("payment_status", "created_at")
    search_fields = ("booking_reference", "user__email", "flight__flight_number")
    readonly_fields = ("booking_reference", "created_at", "updated_at")
    ordering = ("-created_at",)
