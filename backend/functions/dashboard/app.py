from boto3.dynamodb.conditions import Key
from shared.db import get_table, api_response, get_user_id
from shared.slab_engine import TARIFFS, project_cycle


def lambda_handler(event, context):
    user_id = get_user_id(event)
    table = get_table()

    resp = table.query(
        KeyConditionExpression=Key("PK").eq(f"USER#{user_id}"),
        ScanIndexForward=False,
        Limit=30,
    )
    items = resp.get("Items", [])

    profile = None
    readings = []
    for item in items:
        if item.get("SK") == "PROFILE":
            profile = item
        elif str(item.get("SK", "")).startswith("READING#"):
            readings.append(item)

    if not profile:
        profile = {
            "userId": user_id,
            "discom": "UPPCL_URBAN",
            "sanctionedLoadKw": 2.0,
            "cycleStartDay": 1,
            "cycleStartKwh": 0.0,
            "alertEmail": "",
        }

    latest_projection = None
    if readings:
        latest = readings[0]
        latest_projection = project_cycle(
            latest_kwh=float(latest["kwh"]),
            cycle_start_kwh=float(profile.get("cycleStartKwh", 0.0)),
            cycle_start_day=int(profile.get("cycleStartDay", 1)),
            sanctioned_load_kw=float(profile.get("sanctionedLoadKw", 2.0)),
            discom_code=str(profile.get("discom", "UPPCL_URBAN")),
        )

    return api_response(200, {
        "profile": profile,
        "readings": readings,
        "latestProjection": latest_projection,
        "supportedDiscoms": [
            {"code": k, "name": v["name"], "state": v["state"]}
            for k, v in TARIFFS.items()
        ],
    })
