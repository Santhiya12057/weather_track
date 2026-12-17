"""Weather forecast retrieval, unit conversion, provider fallback, and ETA matching."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import requests
from django.conf import settings
from django.core.cache import cache

from routing.exceptions import WeatherProviderError

_ISO_DUR_RE = re.compile(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$")


def kmh_to_mph(kmh: float) -> float:
    return kmh * 0.621371


def mm_to_inches(mm: float) -> float:
    return mm / 25.4


def cm_to_inches(cm: float) -> float:
    return cm / 2.54


def _resolve_zone(tz_name: str | None, utc_offset_seconds: int | None) -> timezone | ZoneInfo:
    if tz_name:
        try:
            return ZoneInfo(tz_name)
        except ZoneInfoNotFoundError:
            pass
    if utc_offset_seconds is not None:
        return timezone(timedelta(seconds=int(utc_offset_seconds)))
    return timezone.utc


def _weather_headers() -> dict[str, str]:
    return {
        "User-Agent": settings.NOMINATIM_USER_AGENT,
        "Accept": "application/json",
    }


def _parse_iso_duration_hours(dur_str: str) -> float:
    match = _ISO_DUR_RE.match(dur_str.strip())
    if not match:
        return 1.0
    days = int(match.group(1) or 0)
    hours = int(match.group(2) or 0)
    minutes = int(match.group(3) or 0)
    total = days * 24.0 + hours + (minutes / 60.0)
    return max(1.0, total)


def _expand_nws_series(
    values: list[dict],
    is_accumulated: bool = False,
    scale: float = 1.0,
) -> dict[datetime, float]:
    """Expand NWS validTime/duration entries into an hourly UTC-keyed dictionary."""
    hourly_map: dict[datetime, float] = {}
    for entry in values or []:
        valid_time = entry.get("validTime")
        raw_val = entry.get("value")
        if not valid_time or raw_val is None or "/" not in valid_time:
            continue
        start_str, dur_str = valid_time.split("/", 1)
        if start_str.endswith("Z"):
            start_str = start_str[:-1] + "+00:00"
        try:
            start_dt = datetime.fromisoformat(start_str).astimezone(timezone.utc)
        except ValueError:
            continue

        dur_hours = _parse_iso_duration_hours(dur_str)
        step_hours = max(1, int(round(dur_hours)))
        val = float(raw_val) * scale
        if is_accumulated:
            val = val / dur_hours

        # Align to exact UTC hour slots covered by this validTime interval
        anchor = start_dt.replace(minute=0, second=0, microsecond=0)
        for offset in range(step_hours):
            hourly_map[anchor + timedelta(hours=offset)] = val
    return hourly_map


def _fetch_nws_point(lat: float, lon: float) -> dict | None:
    """Fetch official NOAA National Weather Service hourly gridpoint forecast for US coordinates."""
    points_url = f"https://api.weather.gov/points/{lat:.4f},{lon:.4f}"
    try:
        p_resp = requests.get(
            points_url,
            headers=_weather_headers(),
            timeout=min(12, settings.REQUEST_TIMEOUT_SECONDS),
        )
        if p_resp.status_code == 404 or not p_resp.ok:
            return None
        props = (p_resp.json() or {}).get("properties") or {}
        grid_url = props.get("forecastGridData")
        tz_name = props.get("timeZone") or "UTC"
        if not grid_url:
            return None

        g_resp = requests.get(
            grid_url,
            headers=_weather_headers(),
            timeout=min(15, settings.REQUEST_TIMEOUT_SECONDS),
        )
        if not g_resp.ok:
            return None
        g_props = (g_resp.json() or {}).get("properties") or {}
    except (requests.RequestException, ValueError):
        return None

    wind_map = _expand_nws_series((g_props.get("windSpeed") or {}).get("values"), is_accumulated=False, scale=1.0)
    rain_map = _expand_nws_series(
        (g_props.get("quantitativePrecipitation") or {}).get("values"),
        is_accumulated=True,
        scale=1.0,
    )
    # NWS snowfallAmount uom is wmoUnit:mm -> convert mm to cm (/ 10.0)
    snow_map = _expand_nws_series(
        (g_props.get("snowfallAmount") or {}).get("values"),
        is_accumulated=True,
        scale=0.1,
    )
    temp_map = _expand_nws_series((g_props.get("temperature") or {}).get("values"), is_accumulated=False, scale=1.0)

    all_hours = sorted(set(wind_map.keys()) | set(rain_map.keys()) | set(temp_map.keys()))
    if not all_hours:
        return None

    local_tz = _resolve_zone(tz_name, 0)
    sample_offset = int((all_hours[0].astimezone(local_tz).utcoffset() or timedelta(0)).total_seconds())

    times = []
    winds = []
    rains = []
    snows = []
    temps = []
    codes = []

    for dt_utc in all_hours:
        local_dt = dt_utc.astimezone(local_tz)
        times.append(local_dt.strftime("%Y-%m-%dT%H:%M"))
        winds.append(wind_map.get(dt_utc))
        rains.append(rain_map.get(dt_utc, 0.0 if dt_utc in wind_map else None))
        snows.append(snow_map.get(dt_utc, 0.0 if dt_utc in wind_map else None))
        temps.append(temp_map.get(dt_utc))
        codes.append(None)

    return {
        "source": "noaa_nws",
        "timezone": tz_name,
        "utc_offset_seconds": sample_offset,
        "hourly": {
            "time": times,
            "wind_speed_10m": winds,
            "precipitation": rains,
            "snowfall": snows,
            "temperature_2m": temps,
            "weather_code": codes,
        },
    }


def _fetch_met_no_point(lat: float, lon: float) -> dict | None:
    """Fetch global hourly forecast from MET Norway Locationforecast 2.0 as a secondary fallback."""
    url = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
    try:
        resp = requests.get(
            url,
            params={"lat": f"{lat:.4f}", "lon": f"{lon:.4f}"},
            headers=_weather_headers(),
            timeout=min(12, settings.REQUEST_TIMEOUT_SECONDS),
        )
        if not resp.ok:
            return None
        payload = resp.json() or {}
    except (requests.RequestException, ValueError):
        return None

    timeseries = ((payload.get("properties") or {}).get("timeseries")) or []
    if not timeseries:
        return None

    # Approximate local solar offset if IANA zone is unknown outside US
    offset_hours = int(round(lon / 15.0))
    offset_seconds = offset_hours * 3600
    local_tz = timezone(timedelta(seconds=offset_seconds))

    times = []
    winds = []
    rains = []
    snows = []
    temps = []
    codes = []

    for idx, entry in enumerate(timeseries):
        t_str = entry.get("time")
        if not t_str:
            continue
        if t_str.endswith("Z"):
            t_str = t_str[:-1] + "+00:00"
        try:
            dt_utc = datetime.fromisoformat(t_str).astimezone(timezone.utc)
        except ValueError:
            continue

        data = entry.get("data") or {}
        instant = (data.get("instant") or {}).get("details") or {}
        next_1h = data.get("next_1_hours") or {}
        next_6h = data.get("next_6_hours") or {}

        wind_ms = instant.get("wind_speed")
        temp_c = instant.get("air_temperature")

        if next_1h:
            precip_mm = (next_1h.get("details") or {}).get("precipitation_amount")
            symbol = (next_1h.get("summary") or {}).get("symbol_code", "")
            step_hours = 1
        elif next_6h:
            raw_6h = (next_6h.get("details") or {}).get("precipitation_amount")
            precip_mm = (float(raw_6h) / 6.0) if raw_6h is not None else None
            symbol = (next_6h.get("summary") or {}).get("symbol_code", "")
            step_hours = 6
        else:
            continue

        wind_kmh = float(wind_ms) * 3.6 if wind_ms is not None else None
        precip_val = float(precip_mm) if precip_mm is not None else None

        is_snow = "snow" in symbol or "sleet" in symbol or (temp_c is not None and float(temp_c) <= 0.0)
        if precip_val is not None:
            rain_mm = 0.0 if is_snow else precip_val
            # Standard 10:1 snow-to-liquid ratio: 1 mm liquid water ~ 1 cm snow
            snow_cm = precip_val if is_snow else 0.0
        else:
            rain_mm = None
            snow_cm = None

        # Fill multi-hour tail smoothly up to next entry
        if idx + 1 < len(timeseries) and step_hours == 6:
            fill_hours = 6
        else:
            fill_hours = 1

        for h_off in range(fill_hours):
            slot_local = (dt_utc + timedelta(hours=h_off)).astimezone(local_tz)
            times.append(slot_local.strftime("%Y-%m-%dT%H:%M"))
            winds.append(wind_kmh)
            rains.append(rain_mm)
            snows.append(snow_cm)
            temps.append(float(temp_c) if temp_c is not None else None)
            codes.append(None)

    return {
        "source": "met_no",
        "timezone": "UTC" if offset_seconds == 0 else f"UTC{offset_hours:+d}",
        "utc_offset_seconds": offset_seconds,
        "hourly": {
            "time": times,
            "wind_speed_10m": winds,
            "precipitation": rains,
            "snowfall": snows,
            "temperature_2m": temps,
            "weather_code": codes,
        },
    }


def _fetch_fallback_point(lat: float, lon: float) -> dict | None:
    """Try NOAA NWS first for US coverage (includes exact IANA timezone & snowfall), then MET Norway."""
    nws = _fetch_nws_point(lat, lon)
    if nws is not None:
        return nws
    return _fetch_met_no_point(lat, lon)


def _fetch_fallback_batch(coords: list[tuple[float, float]]) -> dict[tuple[float, float], dict]:
    results: dict[tuple[float, float], dict] = {}
    if not coords:
        return results

    with ThreadPoolExecutor(max_workers=6) as executor:
        future_map = {
            executor.submit(_fetch_fallback_point, lat, lon): (lat, lon)
            for lat, lon in coords
        }
        for future in as_completed(future_map):
            coord_key = future_map[future]
            try:
                data = future.result()
                if data is not None:
                    results[coord_key] = data
            except Exception:
                continue
    return results


def _fetch_open_meteo_batch(coords: list[tuple[float, float]], forecast_days: int = 7) -> list[dict]:
    """Fetch hourly forecast data for up to 40 coordinates in one batched Open-Meteo call."""
    if not coords:
        return []

    url = f"{settings.OPEN_METEO_BASE_URL}/v1/forecast"
    params = {
        "latitude": ",".join(f"{lat:.4f}" for lat, _ in coords),
        "longitude": ",".join(f"{lon:.4f}" for _, lon in coords),
        "hourly": "wind_speed_10m,precipitation,snowfall,temperature_2m,weather_code",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm",
        "timezone": "auto",
        "forecast_days": forecast_days,
    }

    try:
        resp = requests.get(url, params=params, timeout=settings.REQUEST_TIMEOUT_SECONDS)
    except requests.Timeout as exc:
        raise WeatherProviderError(
            "Open-Meteo weather forecast request timed out.",
            code="weather_timeout",
            status_code=504,
        ) from exc
    except requests.RequestException as exc:
        raise WeatherProviderError(
            f"Unable to reach Open-Meteo API: {exc}",
            code="weather_network_error",
            status_code=502,
        ) from exc

    if not resp.ok:
        reason = None
        try:
            err_json = resp.json()
            if isinstance(err_json, dict):
                reason = err_json.get("reason")
        except ValueError:
            pass
        status_out = 429 if resp.status_code == 429 else 502
        msg = (
            f"Open-Meteo rate limit exceeded: {reason}"
            if resp.status_code == 429 and reason
            else reason or f"Open-Meteo returned HTTP {resp.status_code}."
        )
        raise WeatherProviderError(
            msg,
            code="weather_rate_limited" if resp.status_code == 429 else "weather_http_error",
            status_code=status_out,
        )

    try:
        payload = resp.json()
    except ValueError as exc:
        raise WeatherProviderError(
            "Open-Meteo returned invalid JSON.",
            code="weather_parse_error",
            status_code=502,
        ) from exc

    if isinstance(payload, dict):
        payload["source"] = "open_meteo"
        return [payload]
    if isinstance(payload, list):
        for item in payload:
            if isinstance(item, dict):
                item["source"] = "open_meteo"
        return payload
    raise WeatherProviderError("Unexpected response format from Open-Meteo.")


def fetch_weather_series_for_points(
    points: list[tuple[float, float]],
    forecast_days: int = 7,
) -> dict[tuple[float, float], dict]:
    """
    Retrieve cached or batched Open-Meteo hourly series for a list of (lat, lon) points.
    Falls back automatically to NOAA NWS / MET Norway if Open-Meteo is rate-limited or unreachable.
    """
    results: dict[tuple[float, float], dict] = {}
    missing_coords: list[tuple[float, float]] = []
    seen_missing: set[tuple[float, float]] = set()

    for lat, lon in points:
        key = (round(lat, 3), round(lon, 3))
        cache_key = f"weather_series:{forecast_days}:{key[0]}:{key[1]}"
        cached = cache.get(cache_key)
        if cached is not None:
            results[key] = cached
        elif key not in seen_missing:
            seen_missing.add(key)
            missing_coords.append(key)

    if not missing_coords:
        return results

    # Avoid repeated Open-Meteo calls during active rate-limit cooldown
    om_rate_limited = bool(cache.get("open_meteo_rate_limited"))

    if not om_rate_limited:
        try:
            chunk_size = 40
            for i in range(0, len(missing_coords), chunk_size):
                chunk = missing_coords[i : i + chunk_size]
                batch_responses = _fetch_open_meteo_batch(chunk, forecast_days=forecast_days)
                for coord_key, item in zip(chunk, batch_responses):
                    cache_key = f"weather_series:{forecast_days}:{coord_key[0]}:{coord_key[1]}"
                    cache.set(cache_key, item, timeout=900)
                    results[coord_key] = item
            return results
        except WeatherProviderError as exc:
            if exc.code == "weather_rate_limited":
                cache.set("open_meteo_rate_limited", True, timeout=300)
            # Fall through to NOAA NWS / MET Norway for missing points

    remaining = [c for c in missing_coords if c not in results]
    if remaining:
        # Coarsen fallback queries to ~0.1 deg (~6 mi) cells so NWS/MET.NO returns quickly
        cell_to_coords: dict[tuple[float, float], list[tuple[float, float]]] = {}
        for c in remaining:
            cell = (round(c[0], 1), round(c[1], 1))
            cell_to_coords.setdefault(cell, []).append(c)

        fallback_cells = _fetch_fallback_batch(list(cell_to_coords.keys()))
        for cell, series in fallback_cells.items():
            for orig_coord in cell_to_coords[cell]:
                cache_key = f"weather_series:{forecast_days}:{orig_coord[0]}:{orig_coord[1]}"
                cache.set(cache_key, series, timeout=900)
                results[orig_coord] = series

    if not results:
        raise WeatherProviderError(
            "Unable to retrieve weather forecasts from Open-Meteo or fallback providers."
        )

    return results


def fetch_single_forecast(lat: float, lon: float, hours: int = 48) -> dict:
    """Fetch structured 0..N hour forecast for a single coordinate (used by GET /api/forecast/)."""
    forecast_days = max(2, min(16, (hours // 24) + 2))
    series_map = fetch_weather_series_for_points([(lat, lon)], forecast_days=forecast_days)
    key = (round(lat, 3), round(lon, 3))
    raw = series_map.get(key)
    if not raw:
        raise WeatherProviderError("No forecast data returned for the specified coordinates.")

    hourly = raw.get("hourly") or {}
    times = hourly.get("time") or []
    winds = hourly.get("wind_speed_10m") or []
    rains = hourly.get("precipitation") or []
    snows = hourly.get("snowfall") or []
    temps = hourly.get("temperature_2m") or []
    codes = hourly.get("weather_code") or []

    items = []
    limit = min(len(times), max(1, hours))
    for idx in range(limit):
        wind_kmh = winds[idx] if idx < len(winds) else None
        rain_mm = rains[idx] if idx < len(rains) else None
        snow_cm = snows[idx] if idx < len(snows) else None
        temp_c = temps[idx] if idx < len(temps) else None
        code = codes[idx] if idx < len(codes) else None

        items.append(
            {
                "time": times[idx],
                "wind_mph": round(kmh_to_mph(float(wind_kmh)), 2) if wind_kmh is not None else None,
                "rain_in_hr": round(mm_to_inches(float(rain_mm)), 3) if rain_mm is not None else None,
                "snow_in_hr": round(cm_to_inches(float(snow_cm)), 3) if snow_cm is not None else None,
                "temp_f": round((float(temp_c) * 9.0 / 5.0) + 32.0, 1) if temp_c is not None else None,
                "weather_code": code,
            }
        )

    return {
        "lat": lat,
        "lon": lon,
        "source": raw.get("source", "open_meteo"),
        "timezone": raw.get("timezone", "UTC"),
        "utc_offset_seconds": raw.get("utc_offset_seconds", 0),
        "hourly": items,
    }


def match_hourly_weather(raw_series: dict | None, target_dt_utc: datetime) -> dict:
    """
    Match target_dt_utc to the nearest available hourly entry in the point's local timezone.
    Never replaces missing values with zero; marks weather_available=False when outside forecast range
    or when required fields are null.
    """
    if not raw_series:
        return {
            "weather_available": False,
            "reason": "Forecast series missing for checkpoint coordinates.",
            "local_arrival_time": target_dt_utc.isoformat(),
            "timezone": "UTC",
            "wind_mph": None,
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temp_f": None,
            "weather_code": None,
        }

    tz_name = raw_series.get("timezone")
    utc_offset_s = raw_series.get("utc_offset_seconds")
    local_tz = _resolve_zone(tz_name, utc_offset_s)
    local_target = target_dt_utc.astimezone(local_tz)

    hourly = raw_series.get("hourly") or {}
    times = hourly.get("time") or []
    winds = hourly.get("wind_speed_10m") or []
    rains = hourly.get("precipitation") or []
    snows = hourly.get("snowfall") or []
    temps = hourly.get("temperature_2m") or []
    codes = hourly.get("weather_code") or []

    if not times:
        return {
            "weather_available": False,
            "reason": "Hourly forecast array is empty.",
            "local_arrival_time": local_target.isoformat(),
            "timezone": tz_name or "UTC",
            "wind_mph": None,
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temp_f": None,
            "weather_code": None,
        }

    best_idx = None
    best_diff_seconds = None
    local_naive = local_target.replace(tzinfo=None)

    for idx, t_str in enumerate(times):
        try:
            dt_hour = datetime.fromisoformat(t_str)
        except ValueError:
            continue
        diff = abs((dt_hour - local_naive).total_seconds())
        if best_diff_seconds is None or diff < best_diff_seconds:
            best_diff_seconds = diff
            best_idx = idx

    # Require nearest hourly forecast within 60 minutes (avoid silently matching stale days)
    if best_idx is None or best_diff_seconds is None or best_diff_seconds > 3600:
        return {
            "weather_available": False,
            "reason": "Estimated arrival time is outside available hourly forecast window.",
            "local_arrival_time": local_target.isoformat(),
            "timezone": tz_name or "UTC",
            "wind_mph": None,
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temp_f": None,
            "weather_code": None,
        }

    wind_kmh = winds[best_idx] if best_idx < len(winds) else None
    rain_mm = rains[best_idx] if best_idx < len(rains) else None
    snow_cm = snows[best_idx] if best_idx < len(snows) else None
    temp_c = temps[best_idx] if best_idx < len(temps) else None
    code = codes[best_idx] if best_idx < len(codes) else None

    if wind_kmh is None or rain_mm is None or snow_cm is None:
        return {
            "weather_available": False,
            "reason": "One or more required hourly weather variables were unavailable.",
            "local_arrival_time": local_target.isoformat(),
            "timezone": tz_name or "UTC",
            "forecast_hour_local": times[best_idx],
            "wind_mph": None,
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temp_f": None,
            "weather_code": code,
        }

    # Preserve exact unrounded floats for classification; keep both raw and display-friendly values
    wind_mph_raw = kmh_to_mph(float(wind_kmh))
    rain_in_raw = mm_to_inches(float(rain_mm))
    snow_in_raw = cm_to_inches(float(snow_cm))

    return {
        "weather_available": True,
        "source": raw_series.get("source", "open_meteo"),
        "local_arrival_time": local_target.isoformat(),
        "timezone": tz_name or "UTC",
        "timezone_abbr": local_target.tzname() or (tz_name or "UTC"),
        "forecast_hour_local": times[best_idx],
        "wind_mph_raw": wind_mph_raw,
        "rain_in_hr_raw": rain_in_raw,
        "snow_in_hr_raw": snow_in_raw,
        "wind_mph": round(wind_mph_raw, 2),
        "rain_in_hr": round(rain_in_raw, 3),
        "snow_in_hr": round(snow_in_raw, 3),
        "temp_f": round((float(temp_c) * 9.0 / 5.0) + 32.0, 1) if temp_c is not None else None,
        "weather_code": code,
    }
