"""End-to-end route, weather, risk, and recommendation orchestration service."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from django.core.cache import cache

from routing.exceptions import WeatherProviderError
from routing.services.checkpoint_service import generate_checkpoints
from routing.services.geocoding import geocode_location
from routing.services.recommendation_service import recommend_routes
from routing.services.risk_service import analyze_route_risk, calculate_checkpoint_risk
from routing.services.route_service import generate_route_alternatives
from routing.services.weather_service import (
    _resolve_zone,
    fetch_weather_series_for_points,
    match_hourly_weather,
)


def _evaluate_routes_for_offset(
    *,
    base_routes: list[dict],
    weather_map: dict[tuple[float, float], dict],
    departure_dt_utc: datetime,
    origin_tz_name: str | None,
    origin_utc_offset: int | None,
    load_weight: float,
    forecast_offset_hours: int = 0,
    slider_mode: str = "departure_offset",
    weather_provider_error: str | None = None,
) -> dict:
    """
    Evaluate all routes, checkpoints, risks, and recommendations at a given forecast offset (0..48h).
    """
    origin_tz = _resolve_zone(origin_tz_name, origin_utc_offset)
    offset_delta = timedelta(hours=int(forecast_offset_hours))
    effective_departure_utc = departure_dt_utc + offset_delta
    effective_departure_local = effective_departure_utc.astimezone(origin_tz)

    evaluated_routes = []
    any_forecast_unavailable = False

    for route in base_routes:
        evaluated_checkpoints = []
        for cp in route["base_checkpoints"]:
            elapsed_min = float(cp["elapsed_minutes"])
            if slider_mode == "corridor_snapshot":
                target_utc = effective_departure_utc
            else:
                target_utc = effective_departure_utc + timedelta(minutes=elapsed_min)

            arrival_utc = departure_dt_utc + offset_delta + timedelta(minutes=elapsed_min)
            coord_key = (round(cp["lat"], 3), round(cp["lon"], 3))
            raw_series = weather_map.get(coord_key)
            matched_weather = match_hourly_weather(raw_series, target_utc)
            if not matched_weather.get("weather_available") and weather_provider_error:
                matched_weather["reason"] = weather_provider_error

            if matched_weather.get("weather_available"):
                risk = calculate_checkpoint_risk(
                    wind_mph=matched_weather["wind_mph_raw"],
                    rain_in_hr=matched_weather["rain_in_hr_raw"],
                    snow_in_hr=matched_weather["snow_in_hr_raw"],
                    load_weight=load_weight,
                )
            else:
                any_forecast_unavailable = True
                risk = calculate_checkpoint_risk(
                    wind_mph=None,
                    rain_in_hr=None,
                    snow_in_hr=None,
                    load_weight=load_weight,
                )

            # Strip internal raw float helpers from API output
            public_weather = {
                "weather_available": matched_weather["weather_available"],
                "reason": matched_weather.get("reason"),
                "forecast_hour_local": matched_weather.get("forecast_hour_local"),
                "timezone": matched_weather.get("timezone"),
                "timezone_abbr": matched_weather.get("timezone_abbr"),
                "wind_mph": matched_weather.get("wind_mph"),
                "rain_in_hr": matched_weather.get("rain_in_hr"),
                "snow_in_hr": matched_weather.get("snow_in_hr"),
                "temp_f": matched_weather.get("temp_f"),
                "weather_code": matched_weather.get("weather_code"),
            }

            evaluated_checkpoints.append(
                {
                    "checkpoint_number": cp["checkpoint_number"],
                    "is_origin": cp["is_origin"],
                    "is_destination": cp["is_destination"],
                    "lat": cp["lat"],
                    "lon": cp["lon"],
                    "distance_from_origin_miles": cp["distance_from_origin_miles"],
                    "segment_distance_miles": cp["segment_distance_miles"],
                    "elapsed_minutes": cp["elapsed_minutes"],
                    "estimated_arrival_iso": arrival_utc.isoformat(),
                    "local_arrival_time": matched_weather.get("local_arrival_time"),
                    "timezone": matched_weather.get("timezone"),
                    "timezone_abbr": matched_weather.get("timezone_abbr"),
                    "segment_geometry": cp["segment_geometry"],
                    "weather": public_weather,
                    "risk": risk,
                }
            )

        risk_summary = analyze_route_risk(evaluated_checkpoints, route["distance_miles"])
        evaluated_routes.append(
            {
                "id": route["id"],
                "name": route["name"],
                "corridor_label": route["corridor_label"],
                "distance_miles": route["distance_miles"],
                "duration_minutes": route["duration_minutes"],
                "start_coords": route["start_coords"],
                "end_coords": route["end_coords"],
                "summary": route["summary"],
                "steps": route["steps"][:40],
                "geometry": route["geometry"],
                "risk_summary": risk_summary,
                "checkpoints": evaluated_checkpoints,
            }
        )

    rec = recommend_routes(evaluated_routes)

    forecast_warning = None
    if weather_provider_error:
        forecast_warning = (
            f"{weather_provider_error} Routes and checkpoints are displayed with explicit "
            "unavailable weather status (values are not zeroed)."
        )
    elif any_forecast_unavailable:
        forecast_warning = (
            "Hourly forecast data is unavailable for one or more checkpoints at the selected timestamp "
            "(Open-Meteo provides forecasts up to 16 days ahead). Unavailable readings are marked explicitly and never zeroed."
        )

    return {
        "forecast_offset_hours": int(forecast_offset_hours),
        "slider_mode": slider_mode,
        "selected_forecast_timestamp_utc": effective_departure_utc.isoformat(),
        "selected_forecast_timestamp_local": effective_departure_local.isoformat(),
        "origin_timezone": origin_tz_name or "UTC",
        "origin_timezone_abbr": effective_departure_local.tzname() or (origin_tz_name or "UTC"),
        "recommended_route_id": rec["recommended_route_id"],
        "all_routes_unsafe": rec["all_routes_unsafe"],
        "recommendation_reason": rec["recommendation_reason"],
        "safety_warning": rec["safety_warning"],
        "forecast_warning": forecast_warning,
        "routes": rec["routes"],
    }


def run_route_analysis(validated_data: dict) -> dict:
    """Execute full geocoding, ORS routing, checkpointing, Open-Meteo retrieval, risk & recommendation."""
    origin_text = validated_data["origin"].strip()
    dest_text = validated_data["destination"].strip()
    load_weight = float(validated_data["load_weight"])
    sampling_interval = int(validated_data["sampling_interval"])
    forecast_offset_hours = int(validated_data.get("forecast_offset_hours", 0))
    slider_mode = validated_data.get("slider_mode", "departure_offset")

    origin_coords = validated_data.get("origin_coords")
    if origin_coords and origin_coords.get("lat") is not None and origin_coords.get("lon") is not None:
        origin = {
            "lat": float(origin_coords["lat"]),
            "lon": float(origin_coords["lon"]),
            "display_name": origin_coords.get("display_name") or origin_text,
        }
    else:
        origin = geocode_location(origin_text, field_name="origin")

    dest_coords = validated_data.get("destination_coords")
    if dest_coords and dest_coords.get("lat") is not None and dest_coords.get("lon") is not None:
        destination = {
            "lat": float(dest_coords["lat"]),
            "lon": float(dest_coords["lon"]),
            "display_name": dest_coords.get("display_name") or dest_text,
        }
    else:
        destination = geocode_location(dest_text, field_name="destination")

    route_bundle = generate_route_alternatives(origin, destination)
    raw_routes = route_bundle["routes"]

    # Build base checkpoints for each route using a placeholder UTC anchor first
    placeholder_dt = datetime.now(timezone.utc)
    all_points: list[tuple[float, float]] = [(origin["lat"], origin["lon"])]
    base_routes = []
    for r in raw_routes:
        base_cps = generate_checkpoints(
            coordinates_latlng=r["coordinates_latlng"],
            total_distance_miles=r["raw_distance_miles"],
            total_duration_minutes=r["raw_duration_minutes"],
            sampling_interval_miles=sampling_interval,
            departure_dt=placeholder_dt,
            steps=r["steps"],
        )
        for cp in base_cps:
            all_points.append((cp["lat"], cp["lon"]))
        base_routes.append(
            {
                "id": r["id"],
                "name": r["name"],
                "corridor_label": r["corridor_label"],
                "distance_miles": r["distance_miles"],
                "duration_minutes": r["duration_minutes"],
                "start_coords": r["start_coords"],
                "end_coords": r["end_coords"],
                "summary": r["summary"],
                "steps": r["steps"],
                "geometry": r["geometry"],
                "base_checkpoints": base_cps,
            }
        )

    parsed_dt: datetime = validated_data["departure_datetime"]
    now_utc = datetime.now(timezone.utc)
    approx_days_ahead = max(3, min(16, (parsed_dt.date() - now_utc.date()).days + 5))

    weather_provider_error = None
    try:
        weather_map = fetch_weather_series_for_points(all_points, forecast_days=approx_days_ahead)
    except WeatherProviderError as exc:
        weather_map = {}
        weather_provider_error = exc.message

    sources_used = sorted(
        {series.get("source") for series in weather_map.values() if isinstance(series, dict) and series.get("source")}
    )

    origin_series = weather_map.get((round(origin["lat"], 3), round(origin["lon"], 3))) or {}
    origin_tz_name = origin_series.get("timezone", "UTC")
    origin_utc_offset = origin_series.get("utc_offset_seconds", 0)
    origin_tz = _resolve_zone(origin_tz_name, origin_utc_offset)

    if parsed_dt.tzinfo is None:
        departure_dt_local = parsed_dt.replace(tzinfo=origin_tz)
        departure_dt_utc = departure_dt_local.astimezone(timezone.utc)
    else:
        departure_dt_utc = parsed_dt.astimezone(timezone.utc)

    evaluated = _evaluate_routes_for_offset(
        base_routes=base_routes,
        weather_map=weather_map,
        departure_dt_utc=departure_dt_utc,
        origin_tz_name=origin_tz_name,
        origin_utc_offset=origin_utc_offset,
        load_weight=load_weight,
        forecast_offset_hours=forecast_offset_hours,
        slider_mode=slider_mode,
        weather_provider_error=weather_provider_error,
    )

    analysis_id = str(uuid.uuid4())
    cache.set(
        f"analysis_ctx:{analysis_id}",
        {
            "base_routes": base_routes,
            "weather_map": weather_map,
            "departure_dt_utc": departure_dt_utc,
            "origin_tz_name": origin_tz_name,
            "origin_utc_offset": origin_utc_offset,
            "load_weight": load_weight,
            "sampling_interval": sampling_interval,
            "origin": origin,
            "destination": destination,
            "requested_routes_count": route_bundle["requested_count"],
            "available_routes_count": route_bundle["available_count"],
            "route_notice": route_bundle["route_notice"],
            "weather_provider_error": weather_provider_error,
            "weather_sources": sources_used,
        },
        timeout=1800,
    )

    return {
        "success": True,
        "analysis_id": analysis_id,
        "origin": origin,
        "destination": destination,
        "load_weight": load_weight,
        "sampling_interval": sampling_interval,
        "requested_routes_count": route_bundle["requested_count"],
        "available_routes_count": route_bundle["available_count"],
        "route_notice": route_bundle["route_notice"],
        "weather_sources": sources_used,
        **evaluated,
    }


def recalculate_forecast_slice(
    analysis_id: str,
    forecast_offset_hours: int,
    slider_mode: str = "departure_offset",
) -> dict | None:
    """Recalculate checkpoint risks and recommendations from cached route/weather context."""
    ctx = cache.get(f"analysis_ctx:{analysis_id}")
    if ctx is None:
        return None

    evaluated = _evaluate_routes_for_offset(
        base_routes=ctx["base_routes"],
        weather_map=ctx["weather_map"],
        departure_dt_utc=ctx["departure_dt_utc"],
        origin_tz_name=ctx["origin_tz_name"],
        origin_utc_offset=ctx["origin_utc_offset"],
        load_weight=ctx["load_weight"],
        forecast_offset_hours=forecast_offset_hours,
        slider_mode=slider_mode,
        weather_provider_error=ctx.get("weather_provider_error"),
    )

    return {
        "success": True,
        "analysis_id": analysis_id,
        "origin": ctx["origin"],
        "destination": ctx["destination"],
        "load_weight": ctx["load_weight"],
        "sampling_interval": ctx["sampling_interval"],
        "requested_routes_count": ctx["requested_routes_count"],
        "available_routes_count": ctx["available_routes_count"],
        "route_notice": ctx["route_notice"],
        "weather_sources": ctx.get("weather_sources", []),
        **evaluated,
    }
