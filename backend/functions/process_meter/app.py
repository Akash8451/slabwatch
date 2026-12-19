import json
import os
from datetime import datetime, timezone
import boto3
from shared.db import get_table, to_decimal, api_response, get_user_id
from shared.slab_engine import extract_meter_kwh_from_textract, project_cycle

textract_client = boto3.client("textract")
sns_client = boto3.client("sns")


def lambda_handler(event, context):
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return api_response(400, {"error": "Invalid JSON body"})

    user_id = get_user_id(event, body)
    s3_key = body.get("s3Key")
    manual_kwh = body.get("manualKwh")

    if not s3_key and manual_kwh is None:
        return api_response(400, {"error": "Provide either s3Key or manualKwh"})

    table = get_table()
    profile_resp = table.get_item(Key={"PK": f"USER#{user_id}", "SK": "PROFILE"})
    profile = profile_resp.get("Item") or {
        "userId": user_id,
        "discom": "UPPCL_URBAN",
        "sanctionedLoadKw": 2.0,
        "cycleStartDay": 1,
        "cycleStartKwh": 0.0,
    }

    cycle_start_kwh = float(profile.get("cycleStartKwh", 0.0))
    ocr_result = {
        "kwh": None,
        "confidence": 100.0,
        "candidates": [],
        "needsManualReview": False,
        "source": "MANUAL",
    }

    if manual_kwh is not None:
        detected_kwh = float(manual_kwh)
        ocr_result["kwh"] = detected_kwh
    else:
        bucket = os.environ["UPLOAD_BUCKET"]
        print(f"[SlabWatch] Calling Amazon Textract DetectDocumentText on s3://{bucket}/{s3_key}")
        tex_resp = textract_client.detect_document_text(
            Document={"S3Object": {"Bucket": bucket, "Name": s3_key}}
        )
        blocks = tex_resp.get("Blocks", [])
        ocr_result = extract_meter_kwh_from_textract(blocks, min_kwh=cycle_start_kwh)
        ocr_result["source"] = "TEXTRACT"
        print(f"[SlabWatch] Textract extraction result: {json.dumps(ocr_result)}")

        if ocr_result["kwh"] is None:
            return api_response(422, {
                "error": "Could not confidently extract a kWh reading from the meter image. Please enter it manually.",
                "ocr": ocr_result,
            })
        detected_kwh = float(ocr_result["kwh"])

    projection = project_cycle(
        latest_kwh=detected_kwh,
        cycle_start_kwh=cycle_start_kwh,
        cycle_start_day=int(profile.get("cycleStartDay", 1)),
        sanctioned_load_kw=float(profile.get("sanctionedLoadKw", 2.0)),
        discom_code=str(profile.get("discom", "UPPCL_URBAN")),
    )

    now_iso = datetime.now(timezone.utc).isoformat()
    reading_item = {
        "PK": f"USER#{user_id}",
        "SK": f"READING#{now_iso}",
        "timestamp": now_iso,
        "kwh": detected_kwh,
        "confidence": ocr_result["confidence"],
        "source": ocr_result["source"],
        "s3Key": s3_key or "",
        "usedUnits": projection["usedUnits"],
        "projectedUnits": projection["projectedUnits"],
        "projectedBill": projection["projectedBill"]["totalBill"],
        "slabRisk": projection["slabRisk"],
        "recommendation": projection["recommendation"],
    }
    table.put_item(Item=to_decimal(reading_item))

    alert_sent = False
    topic_arn = os.environ.get("ALERT_TOPIC_ARN")
    if topic_arn and projection["slabRisk"] == "RED":
        subject = f"SlabWatch Alert: Projected {projection['projectedUnits']:.0f} units (RED Slab Risk)"
        message = (
            f"SlabWatch Winter Tariff Alert for {user_id}\n\n"
            f"Latest Meter Reading: {detected_kwh} kWh (Confidence: {ocr_result['confidence']}%)\n"
            f"Units Used This Cycle: {projection['usedUnits']} kWh\n"
            f"Projected Month-End: {projection['projectedUnits']} kWh "
            f"(Est. Bill: Rs {projection['projectedBill']['totalBill']})\n\n"
            f"Actionable Advice:\n{projection['recommendation']}\n"
        )
        sns_client.publish(TopicArn=topic_arn, Subject=subject[:100], Message=message)
        alert_sent = True
        print(f"[SlabWatch] Published SNS RED alert to {topic_arn}")

    return api_response(200, {
        "reading": reading_item,
        "ocr": ocr_result,
        "projection": projection,
        "alertSent": alert_sent,
    })
