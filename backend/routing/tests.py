"""Comprehensive unit and API integration tests for RouteWise backend."""

from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import patch
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from routing.services.checkpoint_service import generate_checkpoints, haversine_miles
from routing.services.recommendation_service import NO_SAFE_ROUTE_MESSAGE, recommend_routes
from routing.services.risk_service import (
    RISK_HIGH,
    RISK_LOW,
    RISK_MODERATE,
    RISK_NO_TRAVEL,
    RISK_SEVERE,
    analyze_route_risk,
    calculate_checkpoint_risk,
    calculate_load_risk,
    classify_rain_risk,
    classify_snow_risk,
    classify_wind_risk,
)
from routing.services.weather_service import (
    _expand_nws_series,
    cm_to_inches,
    kmh_to_mph,
    match_hourly_weather,
    mm_to_inches,
)


class RiskClassificationTests(TestCase):
    def test_wind_risk_boundaries_and_no_prerounding(self):
        self.assertEqual(classify_wind_risk(24.9), RISK_LOW)
        self.assertEqual(classify_wind_risk(24.99), RISK_LOW)
        self.assertEqual(classify_wind_risk(25.0), RISK_MODERATE)
        self.assertEqual(classify_wind_risk(34.99), RISK_MODERATE)
        self.assertEqual(classify_wind_risk(35.0), RISK_HIGH)
        self.assertEqual(classify_wind_risk(44.99), RISK_HIGH)
        self.assertEqual(classify_wind_risk(45.0), RISK_SEVERE)
        self.assertEqual(classify_wind_risk(54.99), RISK_SEVERE)
        self.assertEqual(classify_wind_risk(55.0), RISK_NO_TRAVEL)
        self.assertEqual(classify_wind_risk(72.0), RISK_NO_TRAVEL)

    def test_rain_risk_boundaries(self):
        self.assertEqual(classify_rain_risk(0.09), RISK_LOW)
        self.assertEqual(classify_rain_risk(0.099), RISK_LOW)
        self.assertEqual(classify_rain_risk(0.10), RISK_MODERATE)
        self.assertEqual(classify_rain_risk(0.249), RISK_MODERATE)
        self.assertEqual(classify_rain_risk(0.25), RISK_HIGH)
        self.assertEqual(classify_rain_risk(0.499), RISK_HIGH)
        self.assertEqual(classify_rain_risk(0.50), RISK_SEVERE)
        self.assertEqual(classify_rain_risk(1.00), RISK_SEVERE)
        self.assertEqual(classify_rain_risk(1.01), RISK_NO_TRAVEL)

    def test_snow_risk_boundaries(self):
        self.assertEqual(classify_snow_risk(0.49), RISK_LOW)
        self.assertEqual(classify_snow_risk(0.499), RISK_LOW)
        self.assertEqual(classify_snow_risk(0.50), RISK_MODERATE)
        self.assertEqual(classify_snow_risk(0.999), RISK_MODERATE)
        self.assertEqual(classify_snow_risk(1.00), RISK_HIGH)
        self.assertEqual(classify_snow_risk(1.999), RISK_HIGH)
        self.assertEqual(classify_snow_risk(2.00), RISK_SEVERE)
        self.assertEqual(classify_snow_risk(3.00), RISK_SEVERE)
        self.assertEqual(classify_snow_risk(3.01), RISK_NO_TRAVEL)

    def test_load_risk_strict_greater_than_thresholds(self):
        # 45 mph + 30,000 lb must NOT trigger the > 30,000 No Travel rule
        self.assertEqual(calculate_load_risk(45.0, 30000), RISK_LOW)
        # 45 mph + 30,001 lb MUST trigger No Travel
        self.assertEqual(calculate_load_risk(45.0, 30001), RISK_NO_TRAVEL)
        # 35 mph + 40,000 lb must NOT trigger the > 40,000 Severe rule
        self.assertEqual(calculate_load_risk(35.0, 40000), RISK_LOW)
        # 35 mph + 40,001 lb MUST trigger Severe
        self.assertEqual(calculate_load_risk(35.0, 40001), RISK_SEVERE)
        # 55 mph triggers No Travel for any load
        self.assertEqual(calculate_load_risk(55.0, 5000), RISK_NO_TRAVEL)

    def test_combined_checkpoint_risk_and_missing_weather(self):
        # Wind 35 mph (High=3), load 40,001 lb -> escalated to Severe (4)
        res = calculate_checkpoint_risk(wind_mph=35.0, rain_in_hr=0.0, snow_in_hr=0.0, load_weight=40001)
        self.assertTrue(res["weather_available"])
        self.assertEqual(res["weather_risk_score"], RISK_HIGH)
        self.assertEqual(res["load_risk_score"], RISK_SEVERE)
        self.assertEqual(res["final_risk_score"], RISK_SEVERE)
        self.assertEqual(res["final_risk_label"], "Severe")

        # Rain 1.01 in/hr (No Travel) overrides Low wind
        res_rain = calculate_checkpoint_risk(wind_mph=10.0, rain_in_hr=1.01, snow_in_hr=0.0, load_weight=10000)
        self.assertEqual(res_rain["final_risk_score"], RISK_NO_TRAVEL)

        # Missing weather must NEVER be silently converted to zero/Low
        res_missing = calculate_checkpoint_risk(wind_mph=None, rain_in_hr=0.0, snow_in_hr=0.0, load_weight=35000)
        self.assertFalse(res_missing["weather_available"])
        self.assertIsNone(res_missing["final_risk_score"])
        self.assertEqual(res_missing["final_risk_label"], "Unknown")


class UnitConversionAndWeatherMatchingTests(TestCase):
    def test_unit_conversions(self):
        self.assertAlmostEqual(kmh_to_mph(100.0), 62.1371, places=4)
        self.assertAlmostEqual(mm_to_inches(25.4), 1.0, places=5)
        self.assertAlmostEqual(cm_to_inches(2.54), 1.0, places=5)

    def test_hourly_matching_timezone_and_unavailable_hours(self):
        raw_series = {
            "timezone": "America/New_York",
            "utc_offset_seconds": -18000,
            "hourly": {
                "time": ["2026-12-18T08:00", "2026-12-18T09:00", "2026-12-18T10:00"],
                "wind_speed_10m": [40.2336, 56.327, None],
                "precipitation": [0.0, 6.35, 0.0],
                "snowfall": [0.0, 0.0, 0.0],
                "temperature_2m": [5.0, 4.0, 3.0],
                "weather_code": [3, 61, 3],
            },
        }
        # 14:10 UTC == 09:10 EST -> nearest hour is 09:00 EST
        target_utc = datetime(2026, 12, 18, 14, 10, tzinfo=timezone.utc)
        matched = match_hourly_weather(raw_series, target_utc)
        self.assertTrue(matched["weather_available"])
        self.assertEqual(matched["forecast_hour_local"], "2026-12-18T09:00")
        self.assertAlmostEqual(matched["wind_mph_raw"], kmh_to_mph(56.327), places=4)
        self.assertAlmostEqual(matched["rain_in_hr_raw"], 0.25, places=4)

        # 15:00 UTC == 10:00 EST has wind_speed_10m=None -> must mark unavailable
        null_utc = datetime(2026, 12, 18, 15, 0, tzinfo=timezone.utc)
        matched_null = match_hourly_weather(raw_series, null_utc)
        self.assertFalse(matched_null["weather_available"])
        self.assertIsNone(matched_null["wind_mph"])

        # Far outside forecast window -> must mark unavailable
        far_utc = datetime(2026, 12, 25, 15, 0, tzinfo=timezone.utc)
        matched_far = match_hourly_weather(raw_series, far_utc)
        self.assertFalse(matched_far["weather_available"])

    def test_nws_duration_expansion_accumulated_and_instant(self):
        # 6-hour accumulated rainfall of 15.24 mm -> 2.54 mm/hr per hour slot
        rain_map = _expand_nws_series(
            [{"validTime": "2026-12-18T06:00:00+00:00/PT6H", "value": 15.24}],
            is_accumulated=True,
            scale=1.0,
        )
        self.assertEqual(len(rain_map), 6)
        self.assertAlmostEqual(
            rain_map[datetime(2026, 12, 18, 8, 0, tzinfo=timezone.utc)],
            2.54,
            places=4,
        )
        # 2-hour instantaneous wind speed of 40 km/h -> 40 km/h in both slots
        wind_map = _expand_nws_series(
            [{"validTime": "2026-12-18T06:00:00+00:00/PT2H", "value": 40.0}],
            is_accumulated=False,
            scale=1.0,
        )
        self.assertEqual(len(wind_map), 2)
        self.assertEqual(wind_map[datetime(2026, 12, 18, 7, 0, tzinfo=timezone.utc)], 40.0)


class CheckpointAndRiskMilesTests(TestCase):
    def test_checkpoint_generation_and_eta_interpolation(self):
        # Approx 100-mile straight corridor along latitude 40N
        coords = [(40.0, -75.0), (40.0, -73.11)]
        approx_miles = haversine_miles(coords[0][0], coords[0][1], coords[1][0], coords[1][1])
        departure = datetime(2026, 12, 18, 8, 0, tzinfo=timezone.utc)

        # Total distance 100 miles, duration 120 minutes, interval 25 miles -> 0, 25, 50, 75, 100
        cps = generate_checkpoints(
            coordinates_latlng=coords,
            total_distance_miles=100.0,
            total_duration_minutes=120.0,
            sampling_interval_miles=25,
            departure_dt=departure,
        )
        self.assertAlmostEqual(approx_miles, 100.0, delta=2.0)
        self.assertEqual([cp["distance_from_origin_miles"] for cp in cps], [0.0, 25.0, 50.0, 75.0, 100.0])
        self.assertEqual([cp["elapsed_minutes"] for cp in cps], [0.0, 30.0, 60.0, 90.0, 120.0])
        self.assertEqual(cps[2]["estimated_arrival_iso"], "2026-12-18T09:00:00+00:00")
        self.assertTrue(cps[0]["is_origin"])
        self.assertTrue(cps[-1]["is_destination"])
        # Sum of segment distances equals total route distance without double counting
        self.assertAlmostEqual(sum(cp["segment_distance_miles"] for cp in cps), 100.0, places=3)

    def test_step_duration_eta_interpolation(self):
        # 3 vertices: 0->50 miles takes 30 min (fast highway), 50->100 miles takes 90 min (slow city)
        coords = [(40.0, -75.0), (40.0, -74.055), (40.0, -73.11)]
        departure = datetime(2026, 12, 18, 8, 0, tzinfo=timezone.utc)
        steps = [
            {"duration_minutes": 30.0, "way_points": [0, 1]},
            {"duration_minutes": 90.0, "way_points": [1, 2]},
        ]
        cps = generate_checkpoints(
            coordinates_latlng=coords,
            total_distance_miles=100.0,
            total_duration_minutes=120.0,
            sampling_interval_miles=50,
            departure_dt=departure,
            steps=steps,
        )
        self.assertEqual(len(cps), 3)
        self.assertAlmostEqual(cps[1]["elapsed_minutes"], 30.0, delta=1.0)
        self.assertAlmostEqual(cps[2]["elapsed_minutes"], 120.0, delta=0.5)

    def test_distance_weighted_average_risk_and_risk_miles(self):
        # Segment 1: 80 miles @ Low (1), Segment 2: 20 miles @ Severe (4), Destination: 0 miles
        checkpoints = [
            {
                "segment_distance_miles": 80.0,
                "weather": {"wind_mph": 10.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
                "risk": calculate_checkpoint_risk(10.0, 0.0, 0.0, 20000),
            },
            {
                "segment_distance_miles": 20.0,
                "weather": {"wind_mph": 46.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
                "risk": calculate_checkpoint_risk(46.0, 0.0, 0.0, 20000),
            },
            {
                "segment_distance_miles": 0.0,
                "weather": {"wind_mph": 10.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
                "risk": calculate_checkpoint_risk(10.0, 0.0, 0.0, 20000),
            },
        ]
        summary = analyze_route_risk(checkpoints, total_distance_miles=100.0)
        self.assertEqual(summary["low_risk_miles"], 80.0)
        self.assertEqual(summary["severe_risk_miles"], 20.0)
        self.assertEqual(summary["high_risk_miles"], 0.0)
        # Distance-weighted avg = (80*1 + 20*4) / 100 = 1.6 (NOT unweighted (1+4+1)/3 = 2.0)
        self.assertAlmostEqual(summary["average_risk_score"], 1.6, places=4)
        self.assertEqual(summary["max_risk_score"], RISK_SEVERE)


class RecommendationPriorityTests(TestCase):
    def _make_route(self, rid, severe, high, avg, duration, no_travel=0.0, max_score=2):
        return {
            "id": rid,
            "name": f"Route {rid}",
            "duration_minutes": duration,
            "risk_summary": {
                "severe_risk_miles": severe,
                "high_risk_miles": high,
                "average_risk_score": avg,
                "no_travel_miles": no_travel,
                "has_no_travel": no_travel > 0 or max_score == RISK_NO_TRAVEL,
                "max_risk_score": max_score,
            },
        }

    def test_lexicographical_priority_severe_then_high_then_avg_then_duration(self):
        # Route B has lower avg risk & duration, but Route A has fewer severe miles -> A wins
        r_a = self._make_route("route_1", severe=5.0, high=40.0, avg=2.5, duration=300.0)
        r_b = self._make_route("route_2", severe=10.0, high=0.0, avg=1.4, duration=180.0)
        res = recommend_routes([r_b, r_a])
        self.assertEqual(res["recommended_route_id"], "route_1")

        # Tie on severe miles -> fewest high miles wins
        r_c = self._make_route("route_1", severe=0.0, high=10.0, avg=2.2, duration=300.0)
        r_d = self._make_route("route_2", severe=0.0, high=20.0, avg=1.5, duration=200.0)
        res2 = recommend_routes([r_d, r_c])
        self.assertEqual(res2["recommended_route_id"], "route_1")

        # Tie on severe & high miles -> lowest average risk wins
        r_e = self._make_route("route_1", severe=0.0, high=10.0, avg=1.5, duration=250.0)
        r_f = self._make_route("route_2", severe=0.0, high=10.0, avg=1.8, duration=200.0)
        res3 = recommend_routes([r_f, r_e])
        self.assertEqual(res3["recommended_route_id"], "route_1")

        # Tie on all safety metrics -> shortest travel time wins
        r_g = self._make_route("route_1", severe=0.0, high=10.0, avg=1.5, duration=210.0)
        r_h = self._make_route("route_2", severe=0.0, high=10.0, avg=1.5, duration=190.0)
        res4 = recommend_routes([r_g, r_h])
        self.assertEqual(res4["recommended_route_id"], "route_2")

    def test_no_travel_routes_excluded_and_all_unsafe_warning(self):
        safe_route = self._make_route("route_1", severe=10.0, high=10.0, avg=2.0, duration=300.0)
        unsafe_route = self._make_route("route_2", severe=0.0, high=0.0, avg=1.1, duration=150.0, no_travel=5.0, max_score=5)
        res = recommend_routes([unsafe_route, safe_route])
        self.assertEqual(res["recommended_route_id"], "route_1")
        self.assertFalse(res["all_routes_unsafe"])
        self.assertEqual(unsafe_route["recommendation_status"], "unsafe")

        unsafe_1 = self._make_route("route_1", severe=0.0, high=0.0, avg=2.0, duration=200.0, no_travel=10.0, max_score=5)
        unsafe_2 = self._make_route("route_2", severe=0.0, high=0.0, avg=2.5, duration=220.0, no_travel=15.0, max_score=5)
        res_all_unsafe = recommend_routes([unsafe_1, unsafe_2])
        self.assertIsNone(res_all_unsafe["recommended_route_id"])
        self.assertTrue(res_all_unsafe["all_routes_unsafe"])
        self.assertEqual(res_all_unsafe["safety_warning"], NO_SAFE_ROUTE_MESSAGE)
        self.assertEqual(unsafe_1["recommendation_status"], "unsafe")
        self.assertEqual(unsafe_2["recommendation_status"], "unsafe")


class APIEndpointsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_health_and_config_endpoints(self):
        health = self.client.get("/api/health/")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

        config = self.client.get("/api/config/")
        self.assertEqual(config.status_code, 200)
        self.assertEqual(config.json()["sampling_intervals_miles"], [10, 25, 50])

    def test_geocode_and_forecast_endpoints_mocked(self):
        with patch("routing.views.search_locations") as mock_search:
            mock_search.return_value = [
                {"place_id": 1, "display_name": "New York, NY", "lat": 40.7128, "lon": -74.006, "type": "city"}
            ]
            geo = self.client.get("/api/geocode/?q=New+York")
            self.assertEqual(geo.status_code, 200)
            self.assertEqual(len(geo.json()["results"]), 1)

        with patch("routing.views.fetch_single_forecast") as mock_fc:
            mock_fc.return_value = {
                "lat": 40.7128,
                "lon": -74.006,
                "timezone": "America/New_York",
                "utc_offset_seconds": -18000,
                "hourly": [{"time": "2026-12-18T08:00", "wind_mph": 12.4, "rain_in_hr": 0.0, "snow_in_hr": 0.0}],
            }
            fc = self.client.get("/api/forecast/?lat=40.7128&lon=-74.006&hours=48")
            self.assertEqual(fc.status_code, 200)
            self.assertTrue(fc.json()["success"])
            self.assertEqual(fc.json()["hourly"][0]["wind_mph"], 12.4)

    def test_analyze_validation_errors(self):
        resp = self.client.post(
            "/api/routes/analyze/",
            {
                "origin": "New York, NY",
                "destination": "New York, NY",
                "departure_datetime": "not-a-date",
                "load_weight": -100,
                "sampling_interval": 15,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertFalse(resp.json()["success"])

    @override_settings(ORS_API_KEY="")
    def test_missing_ors_key_returns_503(self):
        with patch("routing.services.analysis_service.geocode_location") as mock_geo:
            mock_geo.side_effect = [
                {"lat": 40.7128, "lon": -74.006, "display_name": "New York, NY"},
                {"lat": 38.9072, "lon": -77.0369, "display_name": "Washington, DC"},
            ]
            resp = self.client.post(
                "/api/routes/analyze/",
                {
                    "origin": "New York, NY",
                    "destination": "Washington, DC",
                    "departure_datetime": "2026-12-18T08:00:00",
                    "load_weight": 35000,
                    "sampling_interval": 25,
                },
                format="json",
            )
            self.assertEqual(resp.status_code, 503)
            self.assertEqual(resp.json()["error"]["code"], "missing_credentials")

    def test_full_analyze_and_forecast_slice_pipeline_mocked(self):
        mock_route_bundle = {
            "routes": [
                {
                    "id": "route_1",
                    "name": "Route 1 (via I-95)",
                    "corridor_label": "via I-95",
                    "geometry": {"type": "LineString", "coordinates": [[-74.006, 40.7128], [-77.0369, 38.9072]]},
                    "coordinates_latlng": [(40.7128, -74.006), (38.9072, -77.0369)],
                    "distance_miles": 225.0,
                    "raw_distance_miles": 225.0,
                    "duration_minutes": 240.0,
                    "raw_duration_minutes": 240.0,
                    "start_coords": {"lat": 40.7128, "lon": -74.006},
                    "end_coords": {"lat": 38.9072, "lon": -77.0369},
                    "summary": {"distance_miles": 225.0, "duration_minutes": 240.0},
                    "steps": [],
                },
                {
                    "id": "route_2",
                    "name": "Route 2 (via I-81)",
                    "corridor_label": "via I-81",
                    "geometry": {"type": "LineString", "coordinates": [[-74.006, 40.7128], [-76.5, 40.2], [-77.0369, 38.9072]]},
                    "coordinates_latlng": [(40.7128, -74.006), (40.2, -76.5), (38.9072, -77.0369)],
                    "distance_miles": 260.0,
                    "raw_distance_miles": 260.0,
                    "duration_minutes": 280.0,
                    "raw_duration_minutes": 280.0,
                    "start_coords": {"lat": 40.7128, "lon": -74.006},
                    "end_coords": {"lat": 38.9072, "lon": -77.0369},
                    "summary": {"distance_miles": 260.0, "duration_minutes": 280.0},
                    "steps": [],
                },
            ],
            "requested_count": 3,
            "available_count": 2,
            "route_notice": "OpenRouteService returned 2 distinct truck route alternative(s).",
        }

        def fake_weather_series(points, forecast_days=16):
            hours = [f"2026-12-18T{h:02d}:00" for h in range(24)] + [f"2026-12-19T{h:02d}:00" for h in range(24)]
            series = {
                "timezone": "America/New_York",
                "utc_offset_seconds": -18000,
                "hourly": {
                    "time": hours,
                    # 20 km/h (~12.4 mph) normally, spike at hour 14 (2pm Dec 18) to 60 km/h (~37.3 mph)
                    "wind_speed_10m": [60.0 if i == 14 else 20.0 for i in range(48)],
                    "precipitation": [0.0 for _ in range(48)],
                    "snowfall": [0.0 for _ in range(48)],
                    "temperature_2m": [5.0 for _ in range(48)],
                    "weather_code": [3 for _ in range(48)],
                },
            }
            return {(round(lat, 3), round(lon, 3)): series for lat, lon in points}

        with (
            patch("routing.services.analysis_service.geocode_location") as mock_geo,
            patch("routing.services.analysis_service.generate_route_alternatives", return_value=mock_route_bundle),
            patch("routing.services.analysis_service.fetch_weather_series_for_points", side_effect=fake_weather_series),
        ):
            mock_geo.side_effect = [
                {"lat": 40.7128, "lon": -74.006, "display_name": "New York, NY"},
                {"lat": 38.9072, "lon": -77.0369, "display_name": "Washington, DC"},
            ]
            resp = self.client.post(
                "/api/routes/analyze/",
                {
                    "origin": "New York, NY",
                    "destination": "Washington, DC",
                    "departure_datetime": "2026-12-18T08:00:00",
                    "load_weight": 42000,
                    "sampling_interval": 50,
                },
                format="json",
            )
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertTrue(body["success"])
            self.assertEqual(body["available_routes_count"], 2)
            self.assertEqual(body["recommended_route_id"], "route_1")
            self.assertIn("analysis_id", body)

            # Now move forecast slider to +6h (corridor_snapshot at 14:00 -> 60 km/h ~ 37.3 mph + 42,000 lb -> Severe!)
            slice_resp = self.client.post(
                "/api/routes/forecast-slice/",
                {
                    "analysis_id": body["analysis_id"],
                    "forecast_offset_hours": 6,
                    "slider_mode": "corridor_snapshot",
                },
                format="json",
            )
            self.assertEqual(slice_resp.status_code, 200)
            slice_body = slice_resp.json()
            self.assertEqual(slice_body["forecast_offset_hours"], 6)
            self.assertGreater(slice_body["routes"][0]["risk_summary"]["severe_risk_miles"], 0)

    def test_weather_provider_outage_returns_routes_with_unavailable_warning(self):
        from routing.exceptions import WeatherProviderError

        mock_route_bundle = {
            "routes": [
                {
                    "id": "route_1",
                    "name": "Route 1 (via I-95)",
                    "corridor_label": "via I-95",
                    "geometry": {"type": "LineString", "coordinates": [[-74.006, 40.7128], [-77.0369, 38.9072]]},
                    "coordinates_latlng": [(40.7128, -74.006), (38.9072, -77.0369)],
                    "distance_miles": 225.0,
                    "raw_distance_miles": 225.0,
                    "duration_minutes": 240.0,
                    "raw_duration_minutes": 240.0,
                    "start_coords": {"lat": 40.7128, "lon": -74.006},
                    "end_coords": {"lat": 38.9072, "lon": -77.0369},
                    "summary": {"distance_miles": 225.0, "duration_minutes": 240.0},
                    "steps": [],
                }
            ],
            "requested_count": 3,
            "available_count": 1,
            "route_notice": "OpenRouteService returned 1 route.",
        }

        with (
            patch("routing.services.analysis_service.geocode_location") as mock_geo,
            patch("routing.services.analysis_service.generate_route_alternatives", return_value=mock_route_bundle),
            patch(
                "routing.services.analysis_service.fetch_weather_series_for_points",
                side_effect=WeatherProviderError("Open-Meteo rate limit exceeded", code="weather_rate_limited", status_code=429),
            ),
        ):
            mock_geo.side_effect = [
                {"lat": 40.7128, "lon": -74.006, "display_name": "New York, NY"},
                {"lat": 38.9072, "lon": -77.0369, "display_name": "Washington, DC"},
            ]
            resp = self.client.post(
                "/api/routes/analyze/",
                {
                    "origin": "New York, NY",
                    "destination": "Washington, DC",
                    "departure_datetime": "2026-12-18T08:00:00",
                    "load_weight": 35000,
                    "sampling_interval": 50,
                },
                format="json",
            )
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertTrue(body["success"])
            self.assertIn("Open-Meteo rate limit exceeded", body["forecast_warning"])
            cp0 = body["routes"][0]["checkpoints"][0]
            self.assertFalse(cp0["weather"]["weather_available"])
            self.assertIsNone(cp0["weather"]["wind_mph"])
            self.assertIsNone(cp0["risk"]["final_risk_score"])


class AuthEndpointsTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_register_login_me_and_logout(self):
        reg = self.client.post(
            "/api/auth/register/",
            {"name": "Jordan Lee", "email": "jordan@fleet.io", "password": "Password123"},
            format="json",
        )
        self.assertEqual(reg.status_code, 201)
        token = reg.json()["token"]
        self.assertEqual(reg.json()["user"]["name"], "Jordan Lee")

        # Me endpoint with token
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["user"]["email"], "jordan@fleet.io")

        # Logout invalidates token
        out = self.client.post("/api/auth/logout/")
        self.assertEqual(out.status_code, 200)
        me_after = self.client.get("/api/auth/me/")
        self.assertEqual(me_after.status_code, 401)

    def test_demo_user_login_and_invalid_credentials(self):
        ok = self.client.post(
            "/api/auth/login/",
            {"email": "dispatch@routewise.io", "password": "RouteWise2026!"},
            format="json",
        )
        self.assertEqual(ok.status_code, 200)
        self.assertIn("token", ok.json())

        bad = self.client.post(
            "/api/auth/login/",
            {"email": "dispatch@routewise.io", "password": "wrong"},
            format="json",
        )
        self.assertEqual(bad.status_code, 401)
