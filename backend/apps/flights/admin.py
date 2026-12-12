from django.contrib import admin

from .models import Flight


@admin.register(Flight)
class FlightAdmin(admin.ModelAdmin):
    list_display = (
        "flight_number",
        "airline",
        "origin_airport",
        "destination_airport",
        "departure_time",
        "price",
        "available_seats",
        "total_seats",
        "status",
    )
    list_filter = ("status", "airline", "origin_airport", "destination_airport")
    search_fields = ("flight_number", "airline", "origin_airport", "destination_airport", "origin_city", "destination_city")
    ordering = ("departure_time",)
