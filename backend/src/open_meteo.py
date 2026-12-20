"""Open-Meteo Air Quality API client with clean offline/rate-limit fallback for Ahmedabad."""

from datetime import datetime, timedelta, timezone
import json
import math
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Tuple


IST = timezone(timedelta(hours=5, minutes=30))
OPEN_METEO_BASE = "https://air-quality-api.open-meteo.com/v1/air-quality"


def _ist_now() -> datetime:
    return datetime.now(IST)


def _fallback_hourly_for_ground(ground_index: int, now_ist: datetime) -> List[Dict[str, Any]]:
    """Generate a realistic Ahmedabad winter diurnal smog curve if Open-Meteo is unreachable.

    Winter inversions peak around 07:00-09:00 and 20:00-23:00, and disperse 13:00-16:00.
    """
    base_offset = [6, 12, 9, -8, -14][ground_index % 5]
    start_day = now_ist.replace(hour=0, minute=0, second=0, microsecond=0)
    points: List[Dict[str, Any]] = []
    for h in range(24):
        ts = start_day + timedelta(hours=h)
        # Morning peak ~8am, afternoon dip ~3pm, evening rise ~9pm
        morning_bump = 32 * math.exp(-((h - 8) ** 2) / 7.0)
        evening_bump = 42 * math.exp(-((h - 21) ** 2) / 9.0)
        afternoon_dip = -26 * math.exp(-((h - 15) ** 2) / 8.0)
        us_aqi = int(round(136 + base_offset + morning_bump + evening_bump + afternoon_dip))
        pm25 = round(max(15.0, (us_aqi - 20) * 0.45), 1)
        pm10 = round(pm25 * 1.65, 1)
        points.append(
            {
                "time": ts.isoformat(timespec="minutes"),
                "hour": h,
                "label": f"{h:02d}:00",
                "usAqi": us_aqi,
                "pm25": pm25,
                "pm10": pm10,
            }
        )
    return points


def fetch_ahmedabad_air_quality(
    grounds: List[Dict[str, Any]], timeout_seconds: float = 6.0
) -> Tuple[Dict[str, Dict[str, Any]], str]:
    """Fetch hourly PM2.5, PM10, and US-AQI from Open-Meteo for all grounds in one call.

    Returns (by_ground_id, data_source_tag).
    """
    now_ist = _ist_now()
    current_hour = now_ist.hour

    lats = ",".join(str(g["latitude"]) for g in grounds)
    lons = ",".join(str(g["longitude"]) for g in grounds)
    params = urllib.parse.urlencode(
        {
            "latitude": lats,
            "longitude": lons,
            "hourly": "pm2_5,pm10,us_aqi",
            "timezone": "Asia/Kolkata",
            "forecast_days": 1,
        }
    )
    url = f"{OPEN_METEO_BASE}?{params}"

    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "ClearAirWindow-WinterHacks/1.0"},
        )
        with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        items = payload if isinstance(payload, list) else [payload]
        if len(items) != len(grounds):
            raise ValueError("Unexpected Open-Meteo response count")

        results: Dict[str, Dict[str, Any]] = {}
        for ground, item in zip(grounds, items):
            hourly = item.get("hourly", {})
            times = hourly.get("time", [])
            us_aqis = hourly.get("us_aqi", [])
            pm25s = hourly.get("pm2_5", [])
            pm10s = hourly.get("pm10", [])

            series: List[Dict[str, Any]] = []
            for idx, t_str in enumerate(times[:24]):
                hour = int(t_str.split("T")[1].split(":")[0]) if "T" in t_str else idx
                aqi_val = us_aqis[idx] if idx < len(us_aqis) and us_aqis[idx] is not None else 135
                pm25_val = pm25s[idx] if idx < len(pm25s) and pm25s[idx] is not None else 50.0
                pm10_val = pm10s[idx] if idx < len(pm10s) and pm10s[idx] is not None else 82.0
                series.append(
                    {
                        "time": t_str,
                        "hour": hour,
                        "label": f"{hour:02d}:00",
                        "usAqi": int(round(aqi_val)),
                        "pm25": round(float(pm25_val), 1),
                        "pm10": round(float(pm10_val), 1),
                    }
                )

            if not series:
                raise ValueError("Empty Open-Meteo hourly series")

            # Use the reading aligned to the simulated station age so stale stations reflect older hours.
            age_hours = int(round(ground["station"]["baseAgeMinutes"] / 60.0))
            sample_hour = max(0, min(len(series) - 1, current_hour - age_hours))
            current_pt = series[sample_hour]
            reported_dt = now_ist - timedelta(minutes=ground["station"]["baseAgeMinutes"])

            results[ground["id"]] = {
                "rawAqi": current_pt["usAqi"],
                "pm25": current_pt["pm25"],
                "pm10": current_pt["pm10"],
                "reportedAt": reported_dt.isoformat(timespec="minutes"),
                "hourlySeries": series,
            }

        return results, "open-meteo-live"

    except (urllib.error.URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError):
        fallback_results: Dict[str, Dict[str, Any]] = {}
        for idx, ground in enumerate(grounds):
            series = _fallback_hourly_for_ground(idx, now_ist)
            age_hours = int(round(ground["station"]["baseAgeMinutes"] / 60.0))
            sample_hour = max(0, min(len(series) - 1, current_hour - age_hours))
            current_pt = series[sample_hour]
            reported_dt = now_ist - timedelta(minutes=ground["station"]["baseAgeMinutes"])

            fallback_results[ground["id"]] = {
                "rawAqi": current_pt["usAqi"],
                "pm25": current_pt["pm25"],
                "pm10": current_pt["pm10"],
                "reportedAt": reported_dt.isoformat(timespec="minutes"),
                "hourlySeries": series,
            }
        return fallback_results, "open-meteo-fallback"
