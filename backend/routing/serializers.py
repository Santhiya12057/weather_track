"""DRF serializers for route analysis, forecast slices, and weather queries."""

from __future__ import annotations

from datetime import datetime
from rest_framework import serializers


class CoordinateSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90.0, max_value=90.0)
    lon = serializers.FloatField(min_value=-180.0, max_value=180.0)
    display_name = serializers.CharField(required=False, allow_blank=True, max_length=500)


class RouteAnalyzeRequestSerializer(serializers.Serializer):
    origin = serializers.CharField(required=True, allow_blank=False, max_length=300)
    destination = serializers.CharField(required=True, allow_blank=False, max_length=300)
    departure_datetime = serializers.CharField(required=True, allow_blank=False)
    load_weight = serializers.FloatField(required=True)
    sampling_interval = serializers.IntegerField(required=True)
    forecast_offset_hours = serializers.IntegerField(required=False, default=0, min_value=0, max_value=48)
    slider_mode = serializers.ChoiceField(
        choices=["departure_offset", "corridor_snapshot"],
        required=False,
        default="departure_offset",
    )
    origin_coords = CoordinateSerializer(required=False, allow_null=True)
    destination_coords = CoordinateSerializer(required=False, allow_null=True)

    def validate_origin(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Origin location is required.")
        return cleaned

    def validate_destination(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Destination location is required.")
        return cleaned

    def validate_departure_datetime(self, value: str) -> datetime:
        cleaned = value.strip()
        if cleaned.endswith("Z"):
            cleaned = cleaned[:-1] + "+00:00"
        try:
            return datetime.fromisoformat(cleaned)
        except ValueError as exc:
            raise serializers.ValidationError(
                "Invalid departure_datetime. Use ISO 8601 format (e.g. 2026-12-18T08:00:00)."
            ) from exc

    def validate_load_weight(self, value: float) -> float:
        if value <= 0:
            raise serializers.ValidationError("Truck load weight must be a positive number (lb).")
        if value > 200000:
            raise serializers.ValidationError("Truck load weight exceeds maximum supported range (200,000 lb).")
        return value

    def validate_sampling_interval(self, value: int) -> int:
        if value not in (10, 25, 50):
            raise serializers.ValidationError("Sampling interval must be 10, 25, or 50 miles.")
        return value

    def validate(self, attrs):
        if attrs["origin"].lower() == attrs["destination"].lower():
            raise serializers.ValidationError(
                {"destination": "Origin and destination cannot be the same location."}
            )
        return attrs


class ForecastSliceRequestSerializer(serializers.Serializer):
    analysis_id = serializers.CharField(required=True, allow_blank=False)
    forecast_offset_hours = serializers.IntegerField(required=True, min_value=0, max_value=48)
    slider_mode = serializers.ChoiceField(
        choices=["departure_offset", "corridor_snapshot"],
        required=False,
        default="departure_offset",
    )
