"""Google Maps Distance Matrix client with local cache + fallback estimation.

Set GOOGLE_MAPS_API_KEY in your environment (or a .env file) for live,
traffic-aware travel times. Without a key, falls back to a fixed estimate
so the app still runs for development/demo.
"""

import os
import time
import logging
import threading
import requests

logger = logging.getLogger(__name__)
GOOGLE_MAPS_API_KEY = os.environ.get("GOOGLE_MAPS_API_KEY", "")
_DISTANCE_MATRIX_URL = "https://maps.googleapis.com/maps/api/distancematrix/json"

# Cache: (origin, destination, mode, departure_time) ->
#   (cached_at, duration_sec, distance_m, status)
_cache = {}
_cache_lock = threading.Lock()
_CACHE_TTL = 24 * 3600  # seconds


def get_travel_time(origin, destination, mode="driving", departure_time="now"):
    """
    Returns (duration_seconds, distance_meters, status).

    status:
        "ok"        — live Google Maps (duration_in_traffic when available)
        "estimated" — fallback when no key / API error
        "error"     — could not determine at all
    """
    if not origin or not destination or origin == destination:
        return 0, 0, "ok"

    key = (origin, destination, mode, departure_time)
    now = time.time()

    with _cache_lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < _CACHE_TTL:
            return hit[1], hit[2], hit[3]

    duration_sec = None
    distance_m = None
    status = "error"

    if GOOGLE_MAPS_API_KEY:
        try:
            params = {
                "origins": origin,
                "destinations": destination,
                "mode": mode,
                "key": GOOGLE_MAPS_API_KEY,
            }
            if departure_time:
                params["departure_time"] = departure_time
            resp = requests.get(_DISTANCE_MATRIX_URL, params=params, timeout=12)
            resp.raise_for_status()
            data = resp.json()
            if not isinstance(data, dict):
                raise ValueError("Invalid distance-matrix response.")
            if data.get("status") == "OK":
                rows = data.get("rows", [])
                if isinstance(rows, list) and rows and isinstance(rows[0], dict) and rows[0].get("elements"):
                    elements = rows[0]["elements"]
                    if isinstance(elements, list) and elements and isinstance(elements[0], dict):
                        element = elements[0]
                        if element.get("status") == "OK":
                            duration = element.get("duration_in_traffic") or element.get("duration")
                            distance = element.get("distance")
                            duration_value = duration.get("value") if isinstance(duration, dict) else None
                            distance_value = distance.get("value") if isinstance(distance, dict) else None
                            if isinstance(duration_value, int) and not isinstance(duration_value, bool) and duration_value >= 0:
                                duration_sec = duration_value
                                distance_m = distance_value if isinstance(distance_value, int) else None
                                status = "ok"
        except (requests.RequestException, ValueError, TypeError, KeyError) as error:
            logger.warning("Travel-time lookup failed; using an estimate (%s).", type(error).__name__)
            duration_sec = None

    # Fallback estimation so the app keeps working without a key
    if duration_sec is None:
        # Rough city estimate: ~15 min per leg + small buffer.
        # Real distance requires geocoding, which needs the API key.
        duration_sec = 900
        distance_m = None
        status = "estimated"

    result = (duration_sec, distance_m, status)
    with _cache_lock:
        _cache[key] = (now,) + result
    return result
