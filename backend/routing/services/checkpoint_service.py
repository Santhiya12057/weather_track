"""Route geometry decoding, distance calculation, checkpoint interpolation, and ETA calculation."""

from __future__ import annotations

import math
from datetime import datetime, timedelta

EARTH_RADIUS_MILES = 3958.7613


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two (lat, lon) coordinates in statute miles."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_MILES * c


def interpolate_coord(p1: tuple[float, float], p2: tuple[float, float], fraction: float) -> tuple[float, float]:
    """Linearly interpolate (lat, lon) along a short polyline segment."""
    f = max(0.0, min(1.0, fraction))
    lat = p1[0] + (p2[0] - p1[0]) * f
    lon = p1[1] + (p2[1] - p1[1]) * f
    return (lat, lon)


def _build_cumulative_profile(
    coordinates_latlng: list[tuple[float, float]],
    total_distance_miles: float | None = None,
    total_duration_minutes: float = 0.0,
    steps: list[dict] | None = None,
) -> tuple[list[float], list[float], float]:
    """
    Build cumulative distance (miles) and cumulative elapsed time (minutes) at every polyline vertex.
    Uses step-level durations from OpenRouteService when available and valid; otherwise falls back to
    distance-proportional interpolation.
    """
    n = len(coordinates_latlng)
    if n == 0:
        return [], [], 0.0

    raw_cum_dist = [0.0]
    for i in range(1, n):
        seg = haversine_miles(
            coordinates_latlng[i - 1][0],
            coordinates_latlng[i - 1][1],
            coordinates_latlng[i][0],
            coordinates_latlng[i][1],
        )
        raw_cum_dist.append(raw_cum_dist[-1] + seg)

    raw_total = raw_cum_dist[-1]
    target_total = total_distance_miles if (total_distance_miles is not None and total_distance_miles > 0) else raw_total

    if raw_total > 0:
        scale = target_total / raw_total
        cum_dist = [d * scale for d in raw_cum_dist]
    else:
        cum_dist = [0.0] * n
        target_total = 0.0

    # Try step-level cumulative elapsed duration if steps cover the polyline indices cleanly
    cum_time = None
    if steps and total_duration_minutes > 0:
        vertex_times = [None] * n
        vertex_times[0] = 0.0
        elapsed_min = 0.0
        valid_steps = True

        for step in steps:
            way_points = step.get("way_points")
            step_dur_min = float(step.get("duration_minutes", 0.0))
            if not way_points or len(way_points) != 2:
                valid_steps = False
                break
            start_idx, end_idx = int(way_points[0]), int(way_points[1])
            if start_idx < 0 or end_idx >= n or end_idx < start_idx:
                valid_steps = False
                break

            seg_len = cum_dist[end_idx] - cum_dist[start_idx]
            for idx in range(start_idx, end_idx + 1):
                if idx == start_idx:
                    vertex_times[idx] = elapsed_min
                elif seg_len > 0:
                    frac = (cum_dist[idx] - cum_dist[start_idx]) / seg_len
                    vertex_times[idx] = elapsed_min + step_dur_min * frac
                else:
                    span = max(1, end_idx - start_idx)
                    vertex_times[idx] = elapsed_min + step_dur_min * ((idx - start_idx) / span)
            elapsed_min += step_dur_min

        if valid_steps and all(t is not None for t in vertex_times):
            # Scale slightly if sum of step durations differs from route summary duration
            if elapsed_min > 0:
                t_scale = total_duration_minutes / elapsed_min
                cum_time = [t * t_scale for t in vertex_times]
            else:
                cum_time = vertex_times

    if cum_time is None:
        if target_total > 0:
            cum_time = [(d / target_total) * total_duration_minutes for d in cum_dist]
        else:
            cum_time = [0.0] * n

    return cum_dist, cum_time, target_total


def _sample_point_and_time(
    target_dist: float,
    coordinates_latlng: list[tuple[float, float]],
    cum_dist: list[float],
    cum_time: list[float],
) -> tuple[tuple[float, float], float, int]:
    """
    Find (lat, lon), elapsed_minutes, and segment index at target_dist along the polyline.
    """
    n = len(coordinates_latlng)
    if target_dist <= 0.0 or n == 1:
        return coordinates_latlng[0], cum_time[0], 0
    if target_dist >= cum_dist[-1]:
        return coordinates_latlng[-1], cum_time[-1], max(0, n - 2)

    # Linear scan is fast for typical ORS polylines; use binary search for large geometries
    lo, hi = 0, n - 2
    while lo <= hi:
        mid = (lo + hi) // 2
        if cum_dist[mid] <= target_dist <= cum_dist[mid + 1]:
            lo = mid
            break
        if cum_dist[mid] < target_dist:
            lo = mid + 1
        else:
            hi = mid - 1
    idx = min(lo, n - 2)

    seg_dist = cum_dist[idx + 1] - cum_dist[idx]
    frac = (target_dist - cum_dist[idx]) / seg_dist if seg_dist > 0 else 0.0
    coord = interpolate_coord(coordinates_latlng[idx], coordinates_latlng[idx + 1], frac)
    elapsed = cum_time[idx] + (cum_time[idx + 1] - cum_time[idx]) * frac
    return coord, elapsed, idx


def _slice_geometry_between_distances(
    start_dist: float,
    end_dist: float,
    start_coord: tuple[float, float],
    end_coord: tuple[float, float],
    coordinates_latlng: list[tuple[float, float]],
    cum_dist: list[float],
) -> list[list[float]]:
    """Return [lat, lon] points along the route between start_dist and end_dist."""
    points: list[list[float]] = [[round(start_coord[0], 6), round(start_coord[1], 6)]]
    for i, d in enumerate(cum_dist):
        if start_dist < d < end_dist:
            pt = coordinates_latlng[i]
            points.append([round(pt[0], 6), round(pt[1], 6)])
    points.append([round(end_coord[0], 6), round(end_coord[1], 6)])
    return points


def generate_checkpoints(
    coordinates_latlng: list[tuple[float, float]],
    total_distance_miles: float | None,
    total_duration_minutes: float,
    sampling_interval_miles: int,
    departure_dt: datetime,
    steps: list[dict] | None = None,
) -> list[dict]:
    """
    Generate ordered weather checkpoints along the actual route geometry at the selected
    mileage interval, always including origin (0 mi) and destination (total distance).
    """
    if not coordinates_latlng:
        return []
    if sampling_interval_miles <= 0:
        raise ValueError("sampling_interval_miles must be positive")

    cum_dist, cum_time, resolved_total_miles = _build_cumulative_profile(
        coordinates_latlng=coordinates_latlng,
        total_distance_miles=total_distance_miles,
        total_duration_minutes=total_duration_minutes,
        steps=steps,
    )

    sample_distances = [0.0]
    next_dist = float(sampling_interval_miles)
    # Include every full interval strictly before destination (skip if < 0.25 mi from end to avoid duplicate endpoint)
    while next_dist < resolved_total_miles - 0.25:
        sample_distances.append(next_dist)
        next_dist += float(sampling_interval_miles)

    if resolved_total_miles > 0.0:
        sample_distances.append(resolved_total_miles)

    sampled = []
    for dist in sample_distances:
        coord, elapsed_min, _ = _sample_point_and_time(dist, coordinates_latlng, cum_dist, cum_time)
        sampled.append((dist, coord, elapsed_min))

    checkpoints = []
    for idx, (dist, coord, elapsed_min) in enumerate(sampled):
        if idx < len(sampled) - 1:
            next_d, next_coord, _ = sampled[idx + 1]
            seg_distance = max(0.0, next_d - dist)
            geom_slice = _slice_geometry_between_distances(
                dist, next_d, coord, next_coord, coordinates_latlng, cum_dist
            )
        else:
            seg_distance = 0.0
            geom_slice = []

        arrival_dt = departure_dt + timedelta(minutes=elapsed_min)
        checkpoints.append(
            {
                "checkpoint_number": idx + 1,
                "is_origin": idx == 0,
                "is_destination": idx == len(sampled) - 1,
                "lat": round(coord[0], 6),
                "lon": round(coord[1], 6),
                "distance_from_origin_miles": round(dist, 2),
                "segment_distance_miles": round(seg_distance, 4),
                "elapsed_minutes": round(elapsed_min, 2),
                "estimated_arrival_iso": arrival_dt.isoformat(),
                "segment_geometry": geom_slice,
            }
        )

    return checkpoints
