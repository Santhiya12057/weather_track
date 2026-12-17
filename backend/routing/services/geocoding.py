"""OpenStreetMap Nominatim geocoding and location autocomplete service."""

from __future__ import annotations

import hashlib
import requests
from django.conf import settings
from django.core.cache import cache

from routing.exceptions import GeocodingError


def _nominatim_headers() -> dict[str, str]:
    return {
        "User-Agent": settings.NOMINATIM_USER_AGENT,
        "Accept": "application/json",
    }


def search_locations(query: str, limit: int = 5) -> list[dict]:
    """Query Nominatim for location autocomplete suggestions."""
    cleaned = (query or "").strip()
    if len(cleaned) < 2:
        return []

    cache_key = f"nominatim_search:{limit}:{hashlib.sha256(cleaned.lower().encode()).hexdigest()}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    url = f"{settings.NOMINATIM_BASE_URL}/search"
    params = {
        "q": cleaned,
        "format": "jsonv2",
        "addressdetails": 1,
        "limit": min(max(1, limit), 8),
    }

    try:
        resp = requests.get(
            url,
            params=params,
            headers=_nominatim_headers(),
            timeout=settings.REQUEST_TIMEOUT_SECONDS,
        )
    except requests.Timeout as exc:
        raise GeocodingError(
            "Location lookup timed out while contacting Nominatim.",
            code="geocoding_timeout",
            status_code=504,
        ) from exc
    except requests.RequestException as exc:
        raise GeocodingError(
            f"Unable to reach geocoding service: {exc}",
            code="geocoding_network_error",
            status_code=502,
        ) from exc

    if resp.status_code == 429:
        raise GeocodingError(
            "Geocoding rate limit reached. Please wait a moment and try again.",
            code="geocoding_rate_limited",
            status_code=429,
        )
    if not resp.ok:
        raise GeocodingError(
            f"Geocoding service returned HTTP {resp.status_code}.",
            code="geocoding_http_error",
            status_code=502,
        )

    try:
        items = resp.json()
    except ValueError as exc:
        raise GeocodingError(
            "Geocoding service returned invalid JSON.",
            code="geocoding_parse_error",
            status_code=502,
        ) from exc

    results = []
    for item in items:
        try:
            results.append(
                {
                    "place_id": item.get("place_id"),
                    "display_name": item.get("display_name", cleaned),
                    "lat": float(item["lat"]),
                    "lon": float(item["lon"]),
                    "type": item.get("type", ""),
                }
            )
        except (KeyError, TypeError, ValueError):
            continue

    cache.set(cache_key, results, timeout=600)
    return results


def geocode_location(query: str, field_name: str = "location") -> dict:
    """Resolve a single location string to coordinates, raising GeocodingError if invalid."""
    cleaned = (query or "").strip()
    if not cleaned:
        raise GeocodingError(f"{field_name.capitalize()} is required.")

    matches = search_locations(cleaned, limit=1)
    if not matches:
        raise GeocodingError(
            f"Could not geocode {field_name}: '{cleaned}'. Please enter a valid city, address, or landmark.",
            code="location_not_found",
            status_code=400,
        )
    return matches[0]
