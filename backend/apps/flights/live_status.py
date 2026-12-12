import hashlib
import logging
from typing import Any

import requests
from django.conf import settings
from django.core.cache import cache

from .models import Flight

logger = logging.getLogger(__name__)

CACHE_TTL_SECONDS = 60
REQUEST_TIMEOUT_SECONDS = 4.5

AIRLABS_STATUS_MAP = {
    "scheduled": Flight.Status.ON_TIME,
    "en-route": Flight.Status.DEPARTED,
    "active": Flight.Status.DEPARTED,
    "landed": Flight.Status.ARRIVED,
    "cancelled": Flight.Status.CANCELLED,
    "delayed": Flight.Status.DELAYED,
}


def _build_mock_status(flight: Flight) -> dict[str, Any]:
    """Deterministic fallback derived from DB status and flight identifiers."""
    seed = int(hashlib.sha256(f"{flight.id}:{flight.flight_number}".encode()).hexdigest()[:8], 16)
    is_airborne = flight.status in {Flight.Status.DEPARTED, Flight.Status.BOARDING}

    if flight.status == Flight.Status.DEPARTED:
        latitude = round(10.0 + (seed % 4000) / 100.0, 4)
        longitude = round(50.0 + ((seed >> 4) % 5000) / 100.0, 4)
        altitude = float(9500 + (seed % 2500))
        speed = float(780 + (seed % 140))
    elif flight.status == Flight.Status.BOARDING:
        latitude = round(12.0 + (seed % 3000) / 100.0, 4)
        longitude = round(55.0 + ((seed >> 4) % 4000) / 100.0, 4)
        altitude = 0.0
        speed = 0.0
    else:
        latitude = None
        longitude = None
        altitude = None
        speed = None

    return {
        "source": "mock",
        "status": flight.status,
        "delay_minutes": flight.delay_minutes,
        "latitude": latitude,
        "longitude": longitude,
        "altitude": altitude,
        "speed": speed,
        "last_updated": flight.status_updated_at.isoformat(),
        "is_live": False if not is_airborne else False,
    }


def _fetch_from_airlabs(flight: Flight, api_key: str) -> dict[str, Any] | None:
    response = requests.get(
        "https://airlabs.co/api/v9/flight",
        params={"flight_iata": flight.flight_number, "api_key": api_key},
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    payload = response.json()
    data = payload.get("response")
    if not isinstance(data, dict) or not data:
        return None

    raw_status = str(data.get("status", "")).lower()
    mapped_status = AIRLABS_STATUS_MAP.get(raw_status, flight.status)
    delay = data.get("delayed") or data.get("dep_delayed") or flight.delay_minutes
    if delay is not None:
        try:
            delay = max(0, int(delay))
            if delay > 0 and mapped_status == Flight.Status.ON_TIME:
                mapped_status = Flight.Status.DELAYED
        except (TypeError, ValueError):
            delay = flight.delay_minutes

    return {
        "source": "airlabs",
        "status": mapped_status,
        "delay_minutes": delay,
        "latitude": data.get("lat"),
        "longitude": data.get("lng"),
        "altitude": data.get("alt"),
        "speed": data.get("speed"),
        "last_updated": str(data.get("updated") or flight.status_updated_at.isoformat()),
        "is_live": True,
    }


def _fetch_from_opensky(flight: Flight) -> dict[str, Any] | None:
    if not flight.icao24 and not flight.callsign:
        return None

    params = {}
    if flight.icao24:
        params["icao24"] = flight.icao24.strip().lower()

    response = requests.get(
        "https://opensky-network.org/api/states/all",
        params=params,
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    if response.status_code == 429:
        logger.warning("OpenSky rate limit (429) hit for flight %s", flight.flight_number)
        return None
    response.raise_for_status()
    payload = response.json()
    states = payload.get("states") or []
    if not states:
        return None

    matched_state = None
    target_callsign = flight.callsign.strip().upper()
    target_icao = flight.icao24.strip().lower()

    for state in states:
        if not isinstance(state, list) or len(state) < 10:
            continue
        icao = str(state[0] or "").strip().lower()
        callsign = str(state[1] or "").strip().upper()
        if (target_icao and icao == target_icao) or (target_callsign and callsign == target_callsign):
            matched_state = state
            break

    if not matched_state:
        return None

    on_ground = bool(matched_state[8])
    velocity_ms = matched_state[9]
    speed_kmh = round(float(velocity_ms) * 3.6, 1) if velocity_ms is not None else None
    altitude = matched_state[7] or matched_state[13]

    return {
        "source": "opensky",
        "status": flight.status if flight.status in {Flight.Status.CANCELLED, Flight.Status.DELAYED} else (
            Flight.Status.BOARDING if on_ground else Flight.Status.DEPARTED
        ),
        "delay_minutes": flight.delay_minutes,
        "latitude": matched_state[6],
        "longitude": matched_state[5],
        "altitude": altitude,
        "speed": speed_kmh,
        "last_updated": flight.status_updated_at.isoformat(),
        "is_live": True,
    }


def get_live_flight_status(flight: Flight) -> dict[str, Any]:
    """
    Resolve normalized flight status via AirLabs -> OpenSky -> deterministic mock.
    Caches for 60s and never raises upstream exceptions.
    """
    cache_key = f"flight_live_status:{flight.id}:{flight.status}:{flight.delay_minutes}:{flight.icao24}:{flight.callsign}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    result: dict[str, Any] | None = None
    airlabs_key = getattr(settings, "AIRLABS_API_KEY", "").strip()

    if airlabs_key:
        try:
            result = _fetch_from_airlabs(flight, airlabs_key)
        except Exception as exc:
            logger.warning("AirLabs lookup failed for flight %s: %s", flight.flight_number, exc)
    else:
        try:
            result = _fetch_from_opensky(flight)
        except Exception as exc:
            logger.warning("OpenSky lookup failed for flight %s: %s", flight.flight_number, exc)

    if result is None:
        result = _build_mock_status(flight)

    cache.set(cache_key, result, timeout=CACHE_TTL_SECONDS)
    return result
