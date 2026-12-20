# SlabWatch — Product Requirements Document (PRD)

## 1. One-Line Pitch
Snap a photo of your digital electricity meter to forecast winter heater/geyser tariff-slab jumps before your monthly bill arrives—and see the exact daily heater hours to cut to stay in the cheaper slab.

## 2. Target Event & Constraints
- **Hackathon:** WeMakeDevs x AWS Winter Hacks (Bharat Builds Tour)
- **Region:** `ap-south-1` (Mumbai) — Free Tier / credits friendly (100% serverless, $0 idle cost)
- **Core Rule:** AWS must be actively used and visibly demonstrated in a sub-3-minute demo video.

## 3. Core User Flow (The Winning Demo)
1. **Setup Profile:** Select DISCOM (default `UPPCL_URBAN`), sanctioned load (kW), billing cycle start day, and starting kWh reading.
2. **Upload Meter Photo (or Click "Try Sample Meter"):**
   - Frontend calls `POST /upload-url` -> receives S3 presigned `PUT` URL.
   - Frontend uploads image directly to S3.
   - Frontend calls `POST /readings/scan` with `s3Key`.
3. **OCR + Honest Fallback:**
   - Lambda calls **Amazon Rekognition (`DetectText`)**, filters out serial numbers/dates via bounding-box height, and returns `{ kwh, confidence, needsManualReview }`.
   - UI shows the extracted kWh + confidence badge + an inline **"Edit if misread"** button (calls `POST /readings/scan` with `manualKwh`).
4. **One Sharp Decision (Green / Amber / Red):**
   - Displays projected month-end units, projected bill (INR), and a **Green / Amber / Red** slab gauge.
   - If **RED**, backend publishes an **Amazon SNS** email alert and the UI shows an interactive **"Heater Hours to Cut"** slider (2 kW = 2 units/hr) updating projected savings in real time.

## 4. Locked API Contract
Base URL: `VITE_API_BASE_URL` (output `ApiEndpoint` from `sam deploy`).
All endpoints accept optional header `X-User-Id` (defaults to `demo-user`).

- `POST /profile`
  - Request: `{ "discom": "UPPCL_URBAN", "sanctionedLoadKw": 2, "cycleStartDay": 1, "cycleStartKwh": 4000, "alertEmail": "you@example.com" }`
  - Response: `{ "message": "Profile saved", "profile": { ... } }`
- `POST /upload-url`
  - Request: `{ "contentType": "image/jpeg" }`
  - Response: `{ "uploadUrl": "https://...", "s3Key": "uploads/demo-user/...", "bucket": "...", "expiresIn": 300 }`
- `POST /readings/scan`
  - Request: `{ "s3Key": "uploads/..." }` OR `{ "manualKwh": 4218.5 }`
  - Response: `{ "reading": { ... }, "ocr": { "kwh": 4218.5, "confidence": 96.4, "needsManualReview": false }, "projection": { "usedUnits": 218.5, "projectedUnits": 364.2, "slabRisk": "RED", "heaterHoursToCutPerDay": 2.1, "potentialSavingsInr": 442, "recommendation": "...", "currentBill": {...}, "projectedBill": {...} }, "alertSent": true }`
- `GET /dashboard`
  - Response: `{ "profile": {...}, "readings": [...], "latestProjection": {...}, "supportedDiscoms": [...] }`

## 5. Sub-3-Minute Demo Video Plan
- **0:00-0:25:** Problem — North Indian winter room heaters/geysers silently push households across UPPCL slabs.
- **0:25-1:25:** Live Amplify URL — upload real meter photo -> show Rekognition confidence badge -> RED slab gauge -> drag heater-hours savings slider.
- **1:25-2:25:** AWS Console Proof — show uploaded image in **S3**, raw Rekognition extraction log in **CloudWatch**, saved reading in **DynamoDB**, and live **SNS** alert email in inbox.
- **2:25-2:50:** Serverless architecture recap & closing.
