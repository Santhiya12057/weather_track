"""REST API views for RouteWise."""

from __future__ import annotations

from datetime import datetime, timezone
from django.conf import settings
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from routing.exceptions import RouteWiseError
from routing.serializers import ForecastSliceRequestSerializer, RouteAnalyzeRequestSerializer
from routing.services.analysis_service import recalculate_forecast_slice, run_route_analysis
from routing.services.geocoding import search_locations
from routing.services.weather_service import fetch_single_forecast


@api_view(["GET"])
def health_check(request):
    key = (settings.ORS_API_KEY or "").strip()
    ors_configured = bool(key and key != "your_openrouteservice_api_key_here")
    return Response(
        {
            "status": "ok",
            "service": "RouteWise API",
            "ors_configured": ors_configured,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    )


@api_view(["GET"])
def public_config(request):
    key = (settings.ORS_API_KEY or "").strip()
    ors_configured = bool(key and key != "your_openrouteservice_api_key_here")
    return Response(
        {
            "app_name": "RouteWise",
            "subtitle": "Intelligent Weather-Aware Truck Routing",
            "sampling_intervals_miles": [10, 25, 50],
            "forecast_horizon_hours": 48,
            "ors_configured": ors_configured,
            "risk_scale": {
                "1": "Low",
                "2": "Moderate",
                "3": "High",
                "4": "Severe",
                "5": "No Travel",
            },
            "units": {
                "distance": "miles",
                "weight": "lb",
                "wind_speed": "mph",
                "rainfall": "in/hr",
                "snowfall": "in/hr",
            },
        }
    )


@api_view(["GET"])
def geocode_search(request):
    query = request.query_params.get("q", "").strip()
    if len(query) < 2:
        return Response({"results": []})
    results = search_locations(query, limit=5)
    return Response({"results": results})


@api_view(["GET"])
def forecast_lookup(request):
    lat_raw = request.query_params.get("lat") or request.query_params.get("latitude")
    lon_raw = request.query_params.get("lon") or request.query_params.get("longitude")
    hours_raw = request.query_params.get("hours", "48")

    if lat_raw is None or lon_raw is None:
        raise RouteWiseError(
            "Both 'lat' and 'lon' query parameters are required.",
            code="missing_coordinates",
            status_code=400,
        )

    try:
        lat = float(lat_raw)
        lon = float(lon_raw)
        hours = int(hours_raw)
    except ValueError as exc:
        raise RouteWiseError(
            "Invalid numeric coordinates or hours parameter.",
            code="invalid_parameters",
            status_code=400,
        ) from exc

    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        raise RouteWiseError(
            "Coordinates out of valid geographic bounds.",
            code="invalid_coordinates",
            status_code=400,
        )

    data = fetch_single_forecast(lat=lat, lon=lon, hours=min(max(1, hours), 168))
    return Response({"success": True, **data})


@api_view(["POST"])
def analyze_routes(request):
    serializer = RouteAnalyzeRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {
                "success": False,
                "error": {
                    "code": "validation_error",
                    "message": "Please correct the highlighted route planning inputs.",
                    "details": serializer.errors,
                },
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    result = run_route_analysis(serializer.validated_data)
    return Response(result, status=status.HTTP_200_OK)


@api_view(["POST"])
def forecast_slice(request):
    serializer = ForecastSliceRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {
                "success": False,
                "error": {
                    "code": "validation_error",
                    "message": "Invalid forecast slider parameters.",
                    "details": serializer.errors,
                },
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    data = serializer.validated_data
    result = recalculate_forecast_slice(
        analysis_id=data["analysis_id"],
        forecast_offset_hours=data["forecast_offset_hours"],
        slider_mode=data["slider_mode"],
    )
    if result is None:
        return Response(
            {
                "success": False,
                "error": {
                    "code": "analysis_expired",
                    "message": "Route analysis session expired. Please recalculate routes.",
                },
            },
            status=status.HTTP_404_NOT_FOUND,
        )
    return Response(result, status=status.HTTP_200_OK)
