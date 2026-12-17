"""OpenRouteService truck route generation service."""

from __future__ import annotations

import hashlib
import requests
from django.conf import settings
from django.core.cache import cache

from routing.exceptions import MissingCredentialError, RoutingProviderError

METERS_TO_MILES = 0.000621371192


def _ensure_ors_key() -> str:
    key = (settings.ORS_API_KEY or "").strip()
    if not key or key == "your_openrouteservice_api_key_here":
        raise MissingCredentialError(
            "OpenRouteService API key is not configured. Set ORS_API_KEY in backend/.env "
            "to enable live truck route generation."
        )
    return key


def _call_ors(payload: dict, api_key: str) -> dict:
    url = f"{settings.ORS_BASE_URL}/v2/directions/driving-hgv/geojson"
    headers = {
        "Authorization": api_key,
        "Content-Type": "application/json",
        "Accept": "application/json, application/geo+json",
    }

    try:
        resp = requests.post(
            url,
            json=payload,
            headers=headers,
            timeout=settings.REQUEST_TIMEOUT_SECONDS,
        )
    except requests.Timeout as exc:
        raise RoutingProviderError(
            "OpenRouteService request timed out.",
            code="ors_timeout",
            status_code=504,
        ) from exc
    except requests.RequestException as exc:
        raise RoutingProviderError(
            f"Unable to reach OpenRouteService: {exc}",
            code="ors_network_error",
            status_code=502,
        ) from exc

    if resp.status_code in (401, 403):
        raise MissingCredentialError(
            "OpenRouteService rejected the configured ORS_API_KEY. Verify your key in backend/.env.",
            code="invalid_ors_credentials",
            status_code=503,
        )

    try:
        data = resp.json()
    except ValueError:
        data = {}

    if not resp.ok:
        err_obj = data.get("error", {}) if isinstance(data, dict) else {}
        err_msg = err_obj.get("message") if isinstance(err_obj, dict) else str(err_obj)
        err_code = err_obj.get("code") if isinstance(err_obj, dict) else None
        raise RoutingProviderError(
            err_msg or f"OpenRouteService returned HTTP {resp.status_code}.",
            code="ors_api_error",
            status_code=400 if resp.status_code == 400 else 502,
            details={"ors_status": resp.status_code, "ors_code": err_code},
        )

    return data


def _extract_route_feature(feature: dict, route_index: int, label_hint: str = "") -> dict | None:
    geometry = feature.get("geometry") or {}
    coords_lonlat = geometry.get("coordinates") or []
    if len(coords_lonlat) < 2:
        return None

    props = feature.get("properties") or {}
    summary = props.get("summary") or {}
    distance_m = float(summary.get("distance", 0.0))
    duration_s = float(summary.get("duration", 0.0))
    distance_miles = distance_m * METERS_TO_MILES
    duration_minutes = duration_s / 60.0

    segments = props.get("segments") or []
    steps = []
    if segments:
        for step in segments[0].get("steps", []):
            steps.append(
                {
                    "instruction": step.get("instruction", ""),
                    "name": step.get("name", ""),
                    "distance_miles": round(float(step.get("distance", 0.0)) * METERS_TO_MILES, 2),
                    "duration_minutes": round(float(step.get("duration", 0.0)) / 60.0, 2),
                    "way_points": step.get("way_points"),
                }
            )

    coords_latlng = [(float(pt[1]), float(pt[0])) for pt in coords_lonlat]
    major_roads = [s["name"] for s in steps if s.get("name") and s["name"] != "-"]
    corridor_label = _pick_corridor_label(major_roads, label_hint, route_index)

    return {
        "id": f"route_{route_index}",
        "name": f"Route {route_index}" + (f" ({corridor_label})" if corridor_label else ""),
        "corridor_label": corridor_label,
        "geometry": {
            "type": "LineString",
            "coordinates": coords_lonlat,
        },
        "coordinates_latlng": coords_latlng,
        "distance_miles": round(distance_miles, 2),
        "raw_distance_miles": distance_miles,
        "duration_minutes": round(duration_minutes, 2),
        "raw_duration_minutes": duration_minutes,
        "start_coords": {"lat": coords_latlng[0][0], "lon": coords_latlng[0][1]},
        "end_coords": {"lat": coords_latlng[-1][0], "lon": coords_latlng[-1][1]},
        "summary": {
            "distance_miles": round(distance_miles, 2),
            "duration_minutes": round(duration_minutes, 2),
            "ascent_m": round(float(props.get("ascent", 0.0)), 1) if props.get("ascent") is not None else None,
            "descent_m": round(float(props.get("descent", 0.0)), 1) if props.get("descent") is not None else None,
        },
        "steps": steps,
    }


def _pick_corridor_label(major_roads: list[str], label_hint: str, route_index: int) -> str:
    # Prefer interstate/highway identifiers when present in ORS step names
    seen = []
    for name in major_roads:
        if any(prefix in name for prefix in ("I-", "I ", "US ", "US-", "SR ", "Route ")):
            if name not in seen:
                seen.append(name)
        if len(seen) >= 2:
            break
    if seen:
        return "via " + ", ".join(seen)
    if label_hint:
        return label_hint
    return "Primary" if route_index == 1 else f"Alternative {route_index - 1}"


def _geometry_signature(route: dict) -> str:
    """Create a coarse geometric fingerprint to detect identical routes without fabricating differences."""
    coords = route["coordinates_latlng"]
    sample_indices = sorted({0, len(coords) // 4, len(coords) // 2, (3 * len(coords)) // 4, len(coords) - 1})
    sampled = [(round(coords[i][0], 3), round(coords[i][1], 3)) for i in sample_indices]
    raw = f"{sampled}|{round(route['distance_miles'], 1)}"
    return hashlib.sha256(raw.encode()).hexdigest()


def generate_route_alternatives(origin: dict, destination: dict) -> dict:
    """
    Request up to 3 genuine truck route alternatives from OpenRouteService.
    Never duplicates or fabricates missing routes; reports exact available count.
    """
    api_key = _ensure_ors_key()

    cache_key = (
        f"ors_routes:{round(origin['lat'], 4)}:{round(origin['lon'], 4)}:"
        f"{round(destination['lat'], 4)}:{round(destination['lon'], 4)}"
    )
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    coords = [[origin["lon"], origin["lat"]], [destination["lon"], destination["lat"]]]
    base_payload = {
        "coordinates": coords,
        "instructions": True,
        "geometry_simplify": False,
    }

    collected_features: list[tuple[dict, str]] = []
    used_fallback_queries = False

    # 1. Request native ORS alternative_routes (up to 3)
    alt_payload = {
        **base_payload,
        "alternative_routes": {
            "target_count": 3,
            "weight_factor": 1.6,
            "share_factor": 0.6,
        },
    }

    try:
        alt_data = _call_ors(alt_payload, api_key)
        for idx, feat in enumerate(alt_data.get("features", [])):
            hint = "Recommended Corridor" if idx == 0 else f"Alternative {idx}"
            collected_features.append((feat, hint))
    except RoutingProviderError as exc:
        # Public ORS rejects alternative_routes for routes exceeding ~100km.
        # Fall back to distinct genuine ORS routing profiles/preferences instead of failing.
        if exc.status_code != 400:
            raise
        used_fallback_queries = True

    # 2. If native alternative_routes returned < 3 or was unsupported for this distance,
    # query distinct genuine ORS route preferences and deduplicate strictly.
    if len(collected_features) < 3:
        fallback_specs = [
            ("Recommended Corridor", {"preference": "recommended"}),
            ("Shortest Distance", {"preference": "shortest"}),
            ("Toll-Free Alternative", {"preference": "recommended", "options": {"avoid_features": ["tollways"]}}),
            ("Non-Highway Alternative", {"preference": "recommended", "options": {"avoid_features": ["highways"]}}),
        ]
        for hint, extra in fallback_specs:
            if len(collected_features) >= 5:
                break
            if not used_fallback_queries and extra == {"preference": "recommended"}:
                continue
            try:
                data = _call_ors({**base_payload, **extra}, api_key)
                for feat in data.get("features", []):
                    collected_features.append((feat, hint))
            except RoutingProviderError:
                continue

    if not collected_features:
        raise RoutingProviderError(
            "OpenRouteService could not find a drivable truck route between these locations.",
            code="no_route_found",
            status_code=400,
        )

    # Deduplicate strictly by geometric fingerprint so identical routes are never presented twice
    unique_routes: list[dict] = []
    seen_sigs: set[str] = set()
    for feat, hint in collected_features:
        parsed = _extract_route_feature(feat, len(unique_routes) + 1, hint)
        if not parsed:
            continue
        sig = _geometry_signature(parsed)
        if sig in seen_sigs:
            continue
        seen_sigs.add(sig)
        unique_routes.append(parsed)
        if len(unique_routes) == 3:
            break

    if not unique_routes:
        raise RoutingProviderError(
            "OpenRouteService returned empty route geometries for this origin and destination.",
            code="empty_route_geometry",
            status_code=502,
        )

    available_count = len(unique_routes)
    route_notice = None
    if available_count < 3:
        route_notice = (
            f"OpenRouteService returned {available_count} distinct truck route alternative(s) "
            "for this corridor (3 requested). Missing alternatives are not fabricated."
        )

    result = {
        "routes": unique_routes,
        "requested_count": 3,
        "available_count": available_count,
        "route_notice": route_notice,
    }
    cache.set(cache_key, result, timeout=900)
    return result
