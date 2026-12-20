"""Confidence-weighted AQI scoring, Haversine distance, and cricket window ranking."""

import math
from typing import Any, Dict, List, Optional


EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return great-circle distance in kilometers between two coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return round(EARTH_RADIUS_KM * c, 2)


def compute_confidence(distance_km: float, age_minutes: float) -> Dict[str, Any]:
    """Compute a 0-100 confidence score and uncertainty margin from distance and reading age.

    A nearby fresh station yields high confidence and a narrow AQI error band.
    A distant or stale station lowers confidence and widens the worst-case AQI margin.
    """
    distance_km = max(0.0, float(distance_km))
    age_minutes = max(0.0, float(age_minutes))

    distance_factor = math.exp(-distance_km / 6.0)
    # Readings within 10 minutes are considered practically real-time.
    effective_age = max(0.0, age_minutes - 10.0)
    freshness_factor = math.exp(-effective_age / 120.0)

    raw_score = 100.0 * (0.55 * distance_factor + 0.45 * freshness_factor)
    score = int(max(5, min(99, round(raw_score))))

    if score >= 70:
        tier = "High"
    elif score >= 40:
        tier = "Medium"
    else:
        tier = "Low"

    # Uncertainty margin widens as confidence drops (from ~±9 AQI at 98 to ±60 AQI at 5).
    uncertainty_margin = int(round(8.0 + (100.0 - score) * 0.55))

    return {
        "confidenceScore": score,
        "confidenceTier": tier,
        "distanceFactor": round(distance_factor, 3),
        "freshnessFactor": round(freshness_factor, 3),
        "uncertaintyMargin": uncertainty_margin,
    }


def aqi_category(aqi: float) -> str:
    """Return standard US-AQI category label."""
    if aqi <= 50:
        return "Good"
    if aqi <= 100:
        return "Moderate"
    if aqi <= 150:
        return "Sensitive Groups"
    if aqi <= 200:
        return "Unhealthy"
    if aqi <= 300:
        return "Very Unhealthy"
    return "Hazardous"


def build_advisory(raw_aqi: float, confidence_tier: str, worst_case_aqi: float) -> Dict[str, str]:
    """Generate captain-friendly practice guidance accounting for uncertainty."""
    if worst_case_aqi <= 120 and confidence_tier == "High":
        return {
            "status": "Recommended",
            "reason": "Cleanest verified air right now with a fresh nearby sensor.",
        }
    if raw_aqi <= 150 and confidence_tier == "Low":
        return {
            "status": "Uncertain — Verify",
            "reason": "Reported AQI looks tempting, but the sensor is too distant or stale to trust blindly.",
        }
    if worst_case_aqi <= 165:
        return {
            "status": "Playable (Short Drills)",
            "reason": "Moderate winter smog; keep high-intensity sprints shorter and hydrate.",
        }
    if worst_case_aqi <= 220:
        return {
            "status": "Caution — Shift Window",
            "reason": "Elevated particulate risk; check afternoon dispersion window before practice.",
        }
    return {
        "status": "Hold Practice",
        "reason": "High winter smog load; move session indoors or wait for cleaner afternoon window.",
    }


def score_ground(
    ground: Dict[str, Any],
    raw_aqi: float,
    pm25: float,
    pm10: float,
    hourly_series: List[Dict[str, Any]],
    distance_km_override: Optional[float] = None,
    age_minutes_override: Optional[float] = None,
    reported_at_iso: Optional[str] = None,
) -> Dict[str, Any]:
    """Produce full confidence-adjusted evaluation and practice windows for one ground."""
    station = ground["station"]
    distance_km = (
        round(float(distance_km_override), 2)
        if distance_km_override is not None
        else haversine_km(
            ground["latitude"],
            ground["longitude"],
            station["latitude"],
            station["longitude"],
        )
    )
    age_minutes = (
        int(round(float(age_minutes_override)))
        if age_minutes_override is not None
        else int(station["baseAgeMinutes"])
    )

    conf = compute_confidence(distance_km, age_minutes)
    margin = conf["uncertaintyMargin"]
    raw_aqi_int = int(round(raw_aqi))
    min_aqi = max(10, raw_aqi_int - margin)
    max_aqi = raw_aqi_int + margin

    # Conservative risk metric used to rank grounds fairly when confidence differs.
    # Penalizes low-confidence readings by leaning toward the upper bound of their error band.
    uncertainty_penalty = round((100 - conf["confidenceScore"]) * 0.45, 1)
    effective_risk_aqi = round(raw_aqi_int + uncertainty_penalty, 1)
    captain_suitability = int(max(1, min(99, round(100 - (effective_risk_aqi * 0.36)))))

    advisory = build_advisory(raw_aqi_int, conf["confidenceTier"], max_aqi)
    windows = evaluate_practice_windows(hourly_series, conf["confidenceScore"], margin)
    best_window = min(windows, key=lambda w: w["effectiveRiskAqi"]) if windows else None

    return {
        "id": ground["id"],
        "name": ground["name"],
        "area": ground["area"],
        "pitchType": ground["pitchType"],
        "latitude": ground["latitude"],
        "longitude": ground["longitude"],
        "stationName": station["name"],
        "distanceKm": distance_km,
        "ageMinutes": age_minutes,
        "reportedAt": reported_at_iso,
        "rawAqi": raw_aqi_int,
        "aqiCategory": aqi_category(raw_aqi_int),
        "pm25": round(float(pm25), 1),
        "pm10": round(float(pm10), 1),
        "confidenceScore": conf["confidenceScore"],
        "confidenceTier": conf["confidenceTier"],
        "distanceFactor": conf["distanceFactor"],
        "freshnessFactor": conf["freshnessFactor"],
        "uncertaintyMargin": margin,
        "aqiRange": [min_aqi, max_aqi],
        "effectiveRiskAqi": effective_risk_aqi,
        "captainSuitability": captain_suitability,
        "advisoryStatus": advisory["status"],
        "advisoryReason": advisory["reason"],
        "bestWindow": best_window,
        "practiceWindows": windows,
        "hourlySeries": hourly_series,
    }


def evaluate_practice_windows(
    hourly_series: List[Dict[str, Any]],
    confidence_score: int,
    margin: int,
) -> List[Dict[str, Any]]:
    """Evaluate classic 2-hour cricket practice windows from hourly forecast points."""
    slots = [
        ("Early Morning Nets", 6, 8),
        ("Late Morning Session", 9, 11),
        ("Afternoon Dispersion", 14, 16),
        ("Evening / Dusk Session", 17, 19),
    ]
    if not hourly_series:
        return []

    by_hour: Dict[int, List[Dict[str, Any]]] = {}
    for pt in hourly_series:
        hour = int(pt["hour"])
        by_hour.setdefault(hour, []).append(pt)

    windows: List[Dict[str, Any]] = []
    # Forecast accuracy also decays slightly relative to current station confidence.
    forecast_confidence = max(25, min(95, int(round(confidence_score * 0.92))))
    uncertainty_penalty = round((100 - forecast_confidence) * 0.35, 1)

    for label, start_h, end_h in slots:
        pts: List[Dict[str, Any]] = []
        for h in range(start_h, end_h + 1):
            if h in by_hour and by_hour[h]:
                pts.append(by_hour[h][0])
        if not pts:
            continue
        avg_aqi = round(sum(p["usAqi"] for p in pts) / len(pts))
        avg_pm25 = round(sum(p["pm25"] for p in pts) / len(pts), 1)
        eff_risk = round(avg_aqi + uncertainty_penalty, 1)
        windows.append(
            {
                "label": label,
                "timeRange": f"{start_h:02d}:00 – {end_h:02d}:00 IST",
                "avgAqi": int(avg_aqi),
                "avgPm25": avg_pm25,
                "effectiveRiskAqi": eff_risk,
                "aqiRange": [max(10, int(avg_aqi - margin * 0.7)), int(avg_aqi + margin * 0.7)],
                "category": aqi_category(avg_aqi),
            }
        )

    windows.sort(key=lambda w: w["effectiveRiskAqi"])
    return windows


def rank_grounds(scored_grounds: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Rank grounds with highest captain suitability (lowest effective risk) first."""
    return sorted(
        scored_grounds,
        key=lambda g: (g["effectiveRiskAqi"], -g["confidenceScore"]),
    )
