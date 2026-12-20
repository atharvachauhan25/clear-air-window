"""API Gateway HTTP API Lambda handler for Clear Air Window."""

from decimal import Decimal
import json
import os
from typing import Any, Dict, Optional

from grounds_data import AHMEDABAD_GROUNDS
from ingest_handler import build_snapshot, persist_snapshot_to_dynamo
from open_meteo import fetch_ahmedabad_air_quality
from scoring import rank_grounds, score_ground


CORS_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
}


def _from_dynamo(value: Any) -> Any:
    """Convert DynamoDB Decimals back into int/float for JSON serialization."""
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, dict):
        return {k: _from_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_dynamo(v) for v in value]
    return value


def _response(status: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "statusCode": status,
        "headers": CORS_HEADERS,
        "body": json.dumps(payload),
    }


def _read_latest_from_dynamo() -> Optional[Dict[str, Any]]:
    table_name = os.environ.get("TABLE_NAME")
    if not table_name:
        return None
    try:
        import boto3

        table = boto3.resource("dynamodb").Table(table_name)
        resp = table.get_item(Key={"PK": "CITY#AHMEDABAD", "SK": "LATEST"})
        item = resp.get("Item")
        if not item:
            return None
        cleaned = _from_dynamo(item)
        cleaned.pop("PK", None)
        cleaned.pop("SK", None)
        cleaned.pop("ttl", None)
        return cleaned
    except Exception:
        return None


def _read_history_from_dynamo(ground_id: str) -> list:
    table_name = os.environ.get("TABLE_NAME")
    if not table_name:
        return []
    try:
        import boto3
        from boto3.dynamodb.conditions import Key

        table = boto3.resource("dynamodb").Table(table_name)
        resp = table.query(
            KeyConditionExpression=Key("PK").eq(f"GROUND#{ground_id}") & Key("SK").begins_with("TS#"),
            ScanIndexForward=False,
            Limit=12,
        )
        return [_from_dynamo(item) for item in resp.get("Items", [])]
    except Exception:
        return []


def handle_request(method: str, path: str, body_str: Optional[str] = None) -> Dict[str, Any]:
    """Core router shared by AWS Lambda and the local HTTP dev server."""
    if method == "OPTIONS":
        return _response(200, {"ok": True})

    if method == "GET" and path == "/health":
        return _response(
            200,
            {
                "status": "ok",
                "service": "clear-air-window-api",
                "city": "Ahmedabad",
                "dynamoConfigured": bool(os.environ.get("TABLE_NAME")),
            },
        )

    if method == "GET" and path == "/grounds":
        snapshot = _read_latest_from_dynamo()
        storage_mode = "dynamodb-cached"
        if snapshot is None:
            snapshot = build_snapshot()
            saved = persist_snapshot_to_dynamo(snapshot)
            storage_mode = "dynamodb-populated" if saved else "live-in-memory"
        snapshot["storageMode"] = storage_mode
        return _response(200, snapshot)

    if method == "POST" and path == "/ingest":
        snapshot = build_snapshot()
        saved = persist_snapshot_to_dynamo(snapshot)
        snapshot["storageMode"] = "dynamodb-refreshed" if saved else "live-in-memory"
        return _response(200, snapshot)

    if method == "GET" and path.startswith("/grounds/") and path.endswith("/history"):
        parts = [p for p in path.split("/") if p]
        if len(parts) == 3:
            ground_id = parts[1]
            history = _read_history_from_dynamo(ground_id)
            return _response(200, {"groundId": ground_id, "history": history})

    if method == "POST" and path == "/simulate":
        try:
            data = json.loads(body_str or "{}")
        except json.JSONDecodeError:
            return _response(400, {"error": "Invalid JSON body"})

        target_id = data.get("groundId")
        ground = next((g for g in AHMEDABAD_GROUNDS if g["id"] == target_id), None)
        if ground is None:
            return _response(404, {"error": "Unknown groundId"})

        raw_by_ground, data_source = fetch_ahmedabad_air_quality(AHMEDABAD_GROUNDS)
        scored = []
        for g in AHMEDABAD_GROUNDS:
            obs = raw_by_ground[g["id"]]
            if g["id"] == target_id:
                scored.append(
                    score_ground(
                        ground=g,
                        raw_aqi=data.get("rawAqi", obs["rawAqi"]),
                        pm25=obs["pm25"],
                        pm10=obs["pm10"],
                        hourly_series=obs["hourlySeries"],
                        distance_km_override=data.get("distanceKm"),
                        age_minutes_override=data.get("ageMinutes"),
                        reported_at_iso=obs["reportedAt"],
                    )
                )
            else:
                scored.append(
                    score_ground(
                        ground=g,
                        raw_aqi=obs["rawAqi"],
                        pm25=obs["pm25"],
                        pm10=obs["pm10"],
                        hourly_series=obs["hourlySeries"],
                        reported_at_iso=obs["reportedAt"],
                    )
                )

        ranked = rank_grounds(scored)
        simulated_ground = next(g for g in ranked if g["id"] == target_id)
        return _response(
            200,
            {
                "dataSource": data_source,
                "simulatedGround": simulated_ground,
                "topPickId": ranked[0]["id"],
                "grounds": ranked,
            },
        )

    return _response(404, {"error": f"Route not found: {method} {path}"})


def lambda_handler(event: Dict[str, Any], context: Any) -> Dict[str, Any]:
    """AWS Lambda entrypoint for HTTP API v2 or REST API."""
    http_ctx = event.get("requestContext", {}).get("http", {})
    method = http_ctx.get("method") or event.get("httpMethod", "GET")
    path = event.get("rawPath") or event.get("path", "/grounds")
    body = event.get("body")
    return handle_request(method, path, body)
