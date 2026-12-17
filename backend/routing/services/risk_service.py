"""Weather risk classification, load-adjusted rules, and route-level risk analytics."""

from __future__ import annotations

RISK_LOW = 1
RISK_MODERATE = 2
RISK_HIGH = 3
RISK_SEVERE = 4
RISK_NO_TRAVEL = 5

RISK_LABELS = {
    RISK_LOW: "Low",
    RISK_MODERATE: "Moderate",
    RISK_HIGH: "High",
    RISK_SEVERE: "Severe",
    RISK_NO_TRAVEL: "No Travel",
}

RISK_COLORS = {
    RISK_LOW: "#16a34a",
    RISK_MODERATE: "#eab308",
    RISK_HIGH: "#f97316",
    RISK_SEVERE: "#dc2626",
    RISK_NO_TRAVEL: "#7f1d1d",
}


def risk_label(score: int | None) -> str:
    if score is None:
        return "Unknown"
    return RISK_LABELS.get(score, "Unknown")


def classify_wind_risk(wind_mph: float) -> int:
    """Classify wind speed (mph) without pre-rounding."""
    if wind_mph < 25.0:
        return RISK_LOW
    if wind_mph < 35.0:
        return RISK_MODERATE
    if wind_mph < 45.0:
        return RISK_HIGH
    if wind_mph < 55.0:
        return RISK_SEVERE
    return RISK_NO_TRAVEL


def classify_rain_risk(rain_in_hr: float) -> int:
    """Classify rainfall rate (inches/hour) without pre-rounding."""
    if rain_in_hr < 0.10:
        return RISK_LOW
    if rain_in_hr < 0.25:
        return RISK_MODERATE
    if rain_in_hr < 0.50:
        return RISK_HIGH
    if rain_in_hr <= 1.00:
        return RISK_SEVERE
    return RISK_NO_TRAVEL


def classify_snow_risk(snow_in_hr: float) -> int:
    """Classify snowfall rate (inches/hour) without pre-rounding."""
    if snow_in_hr < 0.5:
        return RISK_LOW
    if snow_in_hr < 1.0:
        return RISK_MODERATE
    if snow_in_hr < 2.0:
        return RISK_HIGH
    if snow_in_hr <= 3.0:
        return RISK_SEVERE
    return RISK_NO_TRAVEL


def calculate_load_risk(wind_mph: float, load_weight: float) -> int:
    """
    Apply Spotter load-based wind rules using strict greater-than thresholds:
    - Rule 1: Wind >= 55 mph -> No Travel for every load.
    - Rule 2: Wind 45 to < 55 mph (45-54 band) + load > 30,000 lb -> No Travel.
    - Rule 3: Wind 35 to < 45 mph (35-44 band) + load > 40,000 lb -> Severe.
    Returns baseline Low (1) when no load escalation rule triggers.
    """
    if wind_mph >= 55.0:
        return RISK_NO_TRAVEL
    if 45.0 <= wind_mph < 55.0 and load_weight > 30000:
        return RISK_NO_TRAVEL
    if 35.0 <= wind_mph < 45.0 and load_weight > 40000:
        return RISK_SEVERE
    return RISK_LOW


def calculate_checkpoint_risk(
    wind_mph: float | None,
    rain_in_hr: float | None,
    snow_in_hr: float | None,
    load_weight: float,
) -> dict:
    """
    Compute individual weather risks, weather-only max risk, load-adjusted risk,
    and final checkpoint risk. Never replaces missing weather values with zero.
    """
    if wind_mph is None or rain_in_hr is None or snow_in_hr is None:
        return {
            "weather_available": False,
            "wind_risk_score": None,
            "wind_risk_label": "Unknown",
            "rain_risk_score": None,
            "rain_risk_label": "Unknown",
            "snow_risk_score": None,
            "snow_risk_label": "Unknown",
            "weather_risk_score": None,
            "weather_risk_label": "Unknown",
            "load_risk_score": None,
            "load_risk_label": "Unknown",
            "final_risk_score": None,
            "final_risk_label": "Unknown",
            "load_rule_triggered": None,
            "risk_color": "#64748b",
        }

    wind_score = classify_wind_risk(wind_mph)
    rain_score = classify_rain_risk(rain_in_hr)
    snow_score = classify_snow_risk(snow_in_hr)
    weather_score = max(wind_score, rain_score, snow_score)
    load_score = calculate_load_risk(wind_mph, load_weight)
    final_score = max(weather_score, load_score)

    load_rule_triggered = None
    if wind_mph >= 55.0:
        load_rule_triggered = "Wind >= 55 mph triggers No Travel for all loads"
    elif 45.0 <= wind_mph < 55.0 and load_weight > 30000:
        load_rule_triggered = "Wind 45-54 mph with load > 30,000 lb escalates risk to No Travel"
    elif 35.0 <= wind_mph < 45.0 and load_weight > 40000:
        load_rule_triggered = "Wind 35-44 mph with load > 40,000 lb escalates risk to Severe"

    return {
        "weather_available": True,
        "wind_risk_score": wind_score,
        "wind_risk_label": risk_label(wind_score),
        "rain_risk_score": rain_score,
        "rain_risk_label": risk_label(rain_score),
        "snow_risk_score": snow_score,
        "snow_risk_label": risk_label(snow_score),
        "weather_risk_score": weather_score,
        "weather_risk_label": risk_label(weather_score),
        "load_risk_score": load_score,
        "load_risk_label": risk_label(load_score),
        "final_risk_score": final_score,
        "final_risk_label": risk_label(final_score),
        "load_rule_triggered": load_rule_triggered,
        "risk_color": RISK_COLORS[final_score],
    }


def analyze_route_risk(checkpoints: list[dict], total_distance_miles: float) -> dict:
    """
    Aggregate segment-based risk miles and distance-weighted average risk for a route.
    Each checkpoint i represents the following segment [d_i, d_{i+1}] so total classified
    miles equals route distance without double counting.
    """
    miles_by_score = {
        RISK_LOW: 0.0,
        RISK_MODERATE: 0.0,
        RISK_HIGH: 0.0,
        RISK_SEVERE: 0.0,
        RISK_NO_TRAVEL: 0.0,
    }
    unavailable_miles = 0.0
    classified_miles = 0.0
    weighted_risk_sum = 0.0
    max_score = 0
    unavailable_checkpoints = 0

    max_wind = None
    max_rain = None
    max_snow = None
    load_escalations = 0

    for cp in checkpoints:
        risk = cp.get("risk", {})
        final_score = risk.get("final_risk_score")
        seg_miles = float(cp.get("segment_distance_miles", 0.0))

        if not risk.get("weather_available") or final_score is None:
            unavailable_checkpoints += 1
            unavailable_miles += seg_miles
            continue

        if risk.get("load_rule_triggered"):
            load_escalations += 1

        max_score = max(max_score, final_score)
        miles_by_score[final_score] += seg_miles
        weighted_risk_sum += final_score * seg_miles
        classified_miles += seg_miles

        wind_val = cp.get("weather", {}).get("wind_mph")
        rain_val = cp.get("weather", {}).get("rain_in_hr")
        snow_val = cp.get("weather", {}).get("snow_in_hr")
        if wind_val is not None:
            max_wind = wind_val if max_wind is None else max(max_wind, wind_val)
        if rain_val is not None:
            max_rain = rain_val if max_rain is None else max(max_rain, rain_val)
        if snow_val is not None:
            max_snow = snow_val if max_snow is None else max(max_snow, snow_val)

    if classified_miles > 0:
        avg_risk = weighted_risk_sum / classified_miles
    elif checkpoints and any(cp.get("risk", {}).get("weather_available") for cp in checkpoints):
        available_scores = [
            cp["risk"]["final_risk_score"]
            for cp in checkpoints
            if cp.get("risk", {}).get("weather_available") and cp["risk"].get("final_risk_score") is not None
        ]
        avg_risk = sum(available_scores) / len(available_scores)
    else:
        avg_risk = None

    has_no_travel = miles_by_score[RISK_NO_TRAVEL] > 0 or max_score == RISK_NO_TRAVEL
    forecast_available = unavailable_checkpoints == 0

    if not forecast_available and classified_miles == 0:
        summary_text = "Weather forecast data is unavailable for the selected departure window."
    elif has_no_travel:
        summary_text = (
            f"Hazardous No-Travel conditions detected across {miles_by_score[RISK_NO_TRAVEL]:.1f} miles "
            f"(peak wind {max_wind:.1f} mph)." if max_wind is not None else "Hazardous No-Travel conditions detected."
        )
    elif miles_by_score[RISK_SEVERE] > 0:
        summary_text = (
            f"Severe weather risk spans {miles_by_score[RISK_SEVERE]:.1f} miles; "
            f"peak wind {max_wind:.1f} mph." if max_wind is not None else "Severe weather risk detected."
        )
    elif miles_by_score[RISK_HIGH] > 0:
        summary_text = (
            f"High risk across {miles_by_score[RISK_HIGH]:.1f} miles; exercise caution."
        )
    elif miles_by_score[RISK_MODERATE] > 0:
        summary_text = (
            f"Mostly favorable conditions with {miles_by_score[RISK_MODERATE]:.1f} miles of moderate risk."
        )
    else:
        summary_text = "Clear corridor with low weather and wind-load risk along the entire route."

    if unavailable_checkpoints > 0 and classified_miles > 0:
        summary_text += f" ({unavailable_checkpoints} checkpoint(s) missing forecast coverage.)"

    return {
        "total_distance_miles": round(total_distance_miles, 2),
        "total_checkpoints": len(checkpoints),
        "low_risk_miles": round(miles_by_score[RISK_LOW], 2),
        "moderate_risk_miles": round(miles_by_score[RISK_MODERATE], 2),
        "high_risk_miles": round(miles_by_score[RISK_HIGH], 2),
        "severe_risk_miles": round(miles_by_score[RISK_SEVERE], 2),
        "no_travel_miles": round(miles_by_score[RISK_NO_TRAVEL], 2),
        "unavailable_miles": round(unavailable_miles, 2),
        "classified_miles": round(classified_miles, 2),
        "average_risk_score": round(avg_risk, 4) if avg_risk is not None else None,
        "max_risk_score": max_score if max_score > 0 else None,
        "max_risk_label": risk_label(max_score) if max_score > 0 else "Unknown",
        "has_no_travel": has_no_travel,
        "forecast_available": forecast_available,
        "unavailable_checkpoints": unavailable_checkpoints,
        "load_escalations_count": load_escalations,
        "peak_wind_mph": round(max_wind, 2) if max_wind is not None else None,
        "peak_rain_in_hr": round(max_rain, 3) if max_rain is not None else None,
        "peak_snow_in_hr": round(max_snow, 3) if max_snow is not None else None,
        "weather_summary": summary_text,
    }
