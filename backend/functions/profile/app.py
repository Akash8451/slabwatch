import json
from datetime import datetime, timezone
from shared.db import get_table, to_decimal, api_response, get_user_id
from shared.slab_engine import TARIFFS


def lambda_handler(event, context):
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return api_response(400, {"error": "Invalid JSON body"})

    user_id = get_user_id(event, body)
    discom = body.get("discom", "UPPCL_URBAN")
    if discom not in TARIFFS:
        return api_response(400, {"error": f"Unsupported DISCOM. Valid: {list(TARIFFS.keys())}"})

    try:
        sanctioned_load_kw = float(body.get("sanctionedLoadKw", 2.0))
        cycle_start_day = int(body.get("cycleStartDay", 1))
        cycle_start_kwh = float(body.get("cycleStartKwh", 0.0))
    except (TypeError, ValueError):
        return api_response(400, {"error": "sanctionedLoadKw, cycleStartDay, and cycleStartKwh must be numeric"})

    if not (1 <= cycle_start_day <= 28):
        return api_response(400, {"error": "cycleStartDay must be between 1 and 28"})

    item = {
        "PK": f"USER#{user_id}",
        "SK": "PROFILE",
        "userId": user_id,
        "discom": discom,
        "sanctionedLoadKw": sanctioned_load_kw,
        "cycleStartDay": cycle_start_day,
        "cycleStartKwh": cycle_start_kwh,
        "alertEmail": (body.get("alertEmail") or "").strip(),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }

    table = get_table()
    table.put_item(Item=to_decimal(item))
    return api_response(200, {"message": "Profile saved", "profile": item})
