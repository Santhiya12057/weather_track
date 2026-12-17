"""Lexicographical route recommendation engine following Spotter assessment rules."""

from __future__ import annotations

NO_SAFE_ROUTE_MESSAGE = "No safe route is available under the current weather and load conditions."


def _route_sort_key(route: dict) -> tuple:
    """
    Exact priority order:
    1. Fewest Severe miles
    2. Fewest High miles
    3. Lowest distance-weighted average risk
    4. Shortest travel time (duration_minutes)
    """
    risk_summary = route["risk_summary"]
    avg_risk = risk_summary.get("average_risk_score")
    avg_risk_key = avg_risk if avg_risk is not None else float("inf")
    return (
        round(float(risk_summary.get("severe_risk_miles", 0.0)), 4),
        round(float(risk_summary.get("high_risk_miles", 0.0)), 4),
        round(float(avg_risk_key), 4),
        round(float(route.get("duration_minutes", 0.0)), 4),
    )


def recommend_routes(routes: list[dict]) -> dict:
    """
    Evaluate analyzed routes, flag any route with No-Travel segments as unsafe,
    and recommend the safest safe route using lexicographical comparison.
    """
    if not routes:
        return {
            "recommended_route_id": None,
            "all_routes_unsafe": True,
            "recommendation_reason": "No routes were available for evaluation.",
            "safety_warning": "No routes could be generated between the selected locations.",
            "routes": [],
        }

    safe_routes = []
    for route in routes:
        risk_summary = route["risk_summary"]
        has_no_travel = bool(risk_summary.get("has_no_travel"))
        route["is_safe"] = not has_no_travel
        if has_no_travel:
            route["recommendation_status"] = "unsafe"
        else:
            safe_routes.append(route)

    if not safe_routes:
        return {
            "recommended_route_id": None,
            "all_routes_unsafe": True,
            "recommendation_reason": NO_SAFE_ROUTE_MESSAGE,
            "safety_warning": NO_SAFE_ROUTE_MESSAGE,
            "routes": routes,
        }

    sorted_safe = sorted(safe_routes, key=_route_sort_key)
    winner = sorted_safe[0]
    winner_id = winner["id"]

    for route in safe_routes:
        if route["id"] == winner_id:
            route["recommendation_status"] = "recommended"
        else:
            route["recommendation_status"] = "alternative"

    reason = _build_recommendation_reason(winner, sorted_safe)
    has_any_unsafe = any(not r["is_safe"] for r in routes)
    safety_warning = None
    if has_any_unsafe:
        unsafe_names = [r["name"] for r in routes if not r["is_safe"]]
        safety_warning = (
            f"No-Travel conditions detected on {', '.join(unsafe_names)}. "
            "Unsafe route(s) excluded from recommendation."
        )

    return {
        "recommended_route_id": winner_id,
        "all_routes_unsafe": False,
        "recommendation_reason": reason,
        "safety_warning": safety_warning,
        "routes": routes,
    }


def _build_recommendation_reason(winner: dict, sorted_safe: list[dict]) -> str:
    ws = winner["risk_summary"]
    w_sev = ws["severe_risk_miles"]
    w_high = ws["high_risk_miles"]
    w_avg = ws["average_risk_score"]
    w_dur = winner["duration_minutes"]

    if not ws.get("forecast_available") and float(ws.get("classified_miles", 0.0)) == 0.0:
        return (
            f"Weather forecast data is currently unavailable; {winner['name']} is selected by "
            f"shortest travel time ({w_dur:.0f} min) until live weather data is restored."
        )

    if len(sorted_safe) == 1:
        return (
            f"{winner['name']} is the only safe route available "
            f"({w_sev:.1f} severe mi, {w_high:.1f} high-risk mi, "
            f"avg risk {w_avg:.2f}, {w_dur:.0f} min)."
            if w_avg is not None
            else f"{winner['name']} is the only safe route available ({w_dur:.0f} min)."
        )

    runner_up = sorted_safe[1]
    rs = runner_up["risk_summary"]

    if round(w_sev, 4) < round(rs["severe_risk_miles"], 4):
        deciding_factor = (
            f"fewest severe-risk miles ({w_sev:.1f} mi vs {rs['severe_risk_miles']:.1f} mi on {runner_up['name']})"
        )
    elif round(w_high, 4) < round(rs["high_risk_miles"], 4):
        deciding_factor = (
            f"fewest high-risk miles ({w_high:.1f} mi vs {rs['high_risk_miles']:.1f} mi on {runner_up['name']})"
        )
    elif (
        w_avg is not None
        and rs["average_risk_score"] is not None
        and round(w_avg, 4) < round(rs["average_risk_score"], 4)
    ):
        deciding_factor = (
            f"lowest distance-weighted average risk ({w_avg:.2f} vs {rs['average_risk_score']:.2f} on {runner_up['name']})"
        )
    else:
        deciding_factor = (
            f"shortest travel time ({w_dur:.0f} min vs {runner_up['duration_minutes']:.0f} min on {runner_up['name']}) "
            "after equal safety metrics"
        )

    avg_str = f"{w_avg:.2f}" if w_avg is not None else "N/A"
    return (
        f"Recommended {winner['name']} based on {deciding_factor}. "
        f"Totals: {w_sev:.1f} severe mi, {w_high:.1f} high-risk mi, average risk {avg_str}."
    )
