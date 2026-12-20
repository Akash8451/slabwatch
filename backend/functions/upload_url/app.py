import json
import os
import uuid
from datetime import datetime, timezone
import boto3
from shared.db import api_response, get_user_id

# s3_client = boto3.client("s3")
from botocore.config import Config

region = os.environ.get("AWS_REGION", "ap-south-1")
s3_client = boto3.client(
    "s3",
    region_name=region,
    endpoint_url=f"https://s3.{region}.amazonaws.com",
    config=Config(signature_version="s3v4"),
)


def lambda_handler(event, context):
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return api_response(400, {"error": "Invalid JSON body"})

    user_id = get_user_id(event, body)
    content_type = body.get("contentType", "image/jpeg")
    ext = "png" if "png" in content_type.lower() else "jpg"
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    s3_key = f"uploads/{user_id}/{ts}-{uuid.uuid4().hex[:8]}.{ext}"
    bucket = os.environ["UPLOAD_BUCKET"]

    upload_url = s3_client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": bucket,
            "Key": s3_key,
            "ContentType": content_type,
        },
        ExpiresIn=300,
    )

    return api_response(200, {
        "uploadUrl": upload_url,
        "s3Key": s3_key,
        "bucket": bucket,
        "expiresIn": 300,
    })
