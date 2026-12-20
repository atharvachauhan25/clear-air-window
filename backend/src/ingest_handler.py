"""EventBridge-triggered AWS Lambda to ingest Ahmedabad AQI readings into DynamoDB."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
import os
import time
from typing import Any, Dict, List

from grounds_data import AHMEDABAD_GROUNDS
from open_meteo import fetch_ahmedabad_air_quality
from scoring import rank_grounds, score_ground


IST = timezone(timedelta(hours=5, minutes=30))


def _to_dynamo(value: Any) -> Any:
    """Recursively convert floats to Decimal for boto3 DynamoDB compatibility."""
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_to_dynamo(v) for v in value]
    return value


def build_snapshot() -> Dict[str, Any]:
    """Fetch live air quality and compute confidence-ranked grounds."""
    raw_by_ground, data_source = fetch_ahmedabad_air_quality(AHMEDABAD_GROUNDS)
    scored: List[Dict[str, Any]] = []
    for ground in AHMEDABAD_GROUNDS:
        obs = raw_by_ground[ground["id"]]
        scored.append(
            score_ground(
                ground=ground,
                raw_aqi=obs["rawAqi"],
                pm25=obs["pm25"],
                pm10=obs["pm10"],
                hourly_series=obs["hourlySeries"],
                reported_at_iso=obs["reportedAt"],
            )
        )

    ranked = rank_grounds(scored)
    now_ist = datetime.now(IST).isoformat(timespec="seconds")

    # Highlight the core "Hard Part" comparison if a low-confidence ground looks falsely low.
    top_pick = ranked[0]
    naive_best = min(ranked, key=lambda g: g["rawAqi"])
    comparison_note = (
        f"{top_pick['name']} ranks #1 ({top_pick['confidenceTier']} confidence, "
        f"{top_pick['distanceKm']} km away, {top_pick['ageMinutes']}m ago)."
    )
    if naive_best["id"] != top_pick["id"]:
        comparison_note = (
            f"Warning: {naive_best['name']} shows a lower raw AQI ({naive_best['rawAqi']}), "
            f"but its station is {naive_best['distanceKm']} km away and {naive_best['ageMinutes']}m stale "
            f"(band {naive_best['aqiRange'][0]}–{naive_best['aqiRange'][1]}). "
            f"Safer pick: {top_pick['name']} ({top_pick['confidenceTier']} confidence)."
        )

    return {
        "city": "Ahmedabad",
        "generatedAt": now_ist,
        "dataSource": data_source,
        "topPickId": top_pick["id"],
        "comparisonNote": comparison_note,
        "grounds": ranked,
    }


def persist_snapshot_to_dynamo(snapshot: Dict[str, Any]) -> bool:
    """Write latest + time-series snapshot to DynamoDB if TABLE_NAME is configured."""
    table_name = os.environ.get("TABLE_NAME")
    if not table_name:
        return False

    import boto3

    dynamodb = boto3.resource("dynamodb")
    table = dynamodb.Table(table_name)
    ttl_epoch = int(time.time()) + 7 * 24 * 3600
    ts_key = snapshot["generatedAt"]

    with table.batch_writer() as batch:
        batch.put_item(
            Item=_to_dynamo(
                {
                    "PK": "CITY#AHMEDABAD",
                    "SK": "LATEST",
                    "ttl": ttl_epoch,
                    **snapshot,
                }
            )
        )
        for ground in snapshot["grounds"]:
            batch.put_item(
                Item=_to_dynamo(
                    {
                        "PK": f"GROUND#{ground['id']}",
                        "SK": f"TS#{ts_key}",
                        "ttl": ttl_epoch,
                        "groundId": ground["id"],
                        "name": ground["name"],
                        "rawAqi": ground["rawAqi"],
                        "confidenceScore": ground["confidenceScore"],
                        "effectiveRiskAqi": ground["effectiveRiskAqi"],
                        "distanceKm": ground["distanceKm"],
                        "ageMinutes": ground["ageMinutes"],
                        "generatedAt": ts_key,
                    }
                )
            )
    return True


def lambda_handler(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    """AWS Lambda entrypoint invoked by EventBridge every 15 minutes."""
    snapshot = build_snapshot()
    persisted = persist_snapshot_to_dynamo(snapshot)
    return {
        "statusCode": 200,
        "body": json.dumps(
            {
                "ok": True,
                "persistedToDynamoDB": persisted,
                "generatedAt": snapshot["generatedAt"],
                "dataSource": snapshot["dataSource"],
                "topPickId": snapshot["topPickId"],
            }
        ),
    }
