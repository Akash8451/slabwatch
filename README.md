# SlabWatch

**Serverless Winter Electricity-Meter OCR & Tariff-Jump Forecaster** built for **WeMakeDevs x AWS Winter Hacks (`ap-south-1`)**.

| Link | URL |
| :--- | :--- |
| **Live App (AWS Amplify)** | [https://slabwatch.amplify.app/](https://slabwatch.amplify.app/) |
| **Demo Video (<3 min)** | [https://youtu.be/dWV3p2QVlyc](https://youtu.be/dWV3p2QVlyc) |

---

## Why SlabWatch?

Every December and January in North India, electricity bills quietly jump—and most families only find out when the bill lands at the end of the month, when it is too late to do anything about it.

A single 2 kW room heater running for 3 hours a night consumes **180 units a month** on its own. Add a morning storage geyser and a kettle, and a household that normally sits in the cheapest tariff slab crosses into higher per-unit tiers by Week 3. Most Indian homes still have wall-mounted digital meters with no app, no mid-month warning, and no quick way to translate a raw reading like `4125.0 kWh` into *"what will my bill actually be on the 30th?"*

**SlabWatch turns a quick meter photo into a mid-month course correction:**

1. **Snap the meter, skip the math:** Upload a photo of your digital LCD meter (or click **Try Sample Meter**). **Amazon Rekognition** extracts the kWh digits while filtering out serial numbers, dates, and `240V/50Hz` markings—and pauses for a 1-second human review so a glare misread never pollutes your history or triggers a false alert.
2. **Catch the rate jump early:** SlabWatch compares your pace against your state DISCOM's progressive tariff slabs (UPPCL, Delhi BSES/TPDDL, BESCOM, or MSEDCL), flags the exact day you will cross into a costlier tier, and fires an **Amazon SNS** email alert when higher-slab usage is projected.
3. **Agree on cuts as a household:** Drag the Room Heater, Storage Geyser, and Kettle sliders (or hit **Avoid rate jump**) to see the exact daily hours to trim, inspect the transparent `₹` bill breakdown (tiered energy + fixed load charge + electricity duty), and share a ready-made action plan straight to the **family WhatsApp group**.

## Screenshots

### Before vs. After Winter Load Cuts

| Higher Slab Active | After Winter Cuts — Safe · Base Rate |
| :---: | :---: |
| ![Default Overview — Higher Slab Active](docs/screenshots/01-overview-higher-slab.png) | ![After 1-Click Avoid rate jump](docs/screenshots/04-overview-after-cuts.png) |
| *Default Overview — `Higher Slab Active` (`₹1,323`, projected `188 units`, breaches `150-unit` slab around Day 24)* | *After 1-Click `Avoid rate jump` — `148 units` (`−₹251 saved`), `151–300` slab `Avoided`, cuts Room Heater & Geyser by `1.0h/day` each* |

### 2-Step Amazon Rekognition OCR & Multi-Appliance Budgeter

| 2-Step Amazon Rekognition Review | Winter Load Budgeter |
| :---: | :---: |
| ![2-Step Amazon Rekognition Review](docs/screenshots/02-rekognition-review.png) | ![Winter Load Budgeter](docs/screenshots/05-budgeter-slab-diff.png) |
| *2-Step Amazon Rekognition Review (`92.1%` confidence) — human-in-the-loop verification catches LCD decimal drops (`4218` vs `4218.5`) before writing to DynamoDB or triggering SNS* | *Winter Load Budgeter — 3-appliance sliders, live `Slab-by-Slab ₹ Bill Breakdown` diff, and synced 30-day forecast curve* |

<details>
<summary>More views: Itemized Bill Receipt, AWS Pipeline Trace &amp; Mobile (375px)</summary>

| Itemized Bill Receipt | AWS Pipeline Trace &amp; History |
| :---: | :---: |
| ![Itemized Bill Breakdown Modal](docs/screenshots/03-bill-breakdown-modal.png) | ![History and AWS Serverless Pipeline Trace](docs/screenshots/07-history-aws-trace.png) |
| *1-click itemized energy + fixed + 5% duty receipt &amp; DISCOM tier table* | *Chronological reading deltas, AWS Serverless Pipeline Trace, and 5 supported Indian DISCOMs* |

<p align="center">
  <img src="docs/screenshots/10-mobile-overview.png" alt="Responsive 375px mobile layout" width="320" /><br />
  <em>Responsive <code>375px</code> mobile layout — zero horizontal overflow, <code>100</code> Accessibility / Best Practices / SEO</em>
</p>

</details>

## Architecture

```mermaid
flowchart LR
  Client["Browser / Mobile (React + Vite on AWS Amplify)"]
  APIGW["Amazon API Gateway (HTTP API)"]
  Lambda["AWS Lambda (Python 3.13)"]
  S3["Amazon S3 (Direct Presigned PUT, 30-day lifecycle)"]
  Rek["Amazon Rekognition (DetectText)"]
  DDB["Amazon DynamoDB (Single-Table PK/SK)"]
  SNS["Amazon SNS (Higher-Slab Email Alerts)"]

  Client --> APIGW
  APIGW --> Lambda
  Client -.->|Direct binary PUT| S3
  Lambda --> S3
  Lambda --> Rek
  Lambda --> DDB
  Lambda --> SNS
```

## Key Engineering Decisions

| Decision | Why It Matters |
| :--- | :--- |
| **Direct-to-S3 Presigned PUTs (`s3v4`, regional `ap-south-1`)** | Keeps binary image uploads off API Gateway and Lambda payloads, cutting latency and request size overhead. |
| **2-Step `previewOnly` Rekognition Review** | Bounding-box height filtering rejects serial numbers, voltage, and dates, while human confirmation prevents LCD glare misreads from poisoning DynamoDB or firing false SNS alerts. |
| **Client-Mirrored Tariff Engine** | Enables instant 60fps appliance slider simulation, live SVG forecast bending, and itemized `₹` bill breakdown without spamming Lambda invocations. |
| **Serverless Cost Profile** | `$0/month` idle footprint (`PAY_PER_REQUEST` DynamoDB + 30-day S3 expiry); `~$0.00125` per meter scan on Amazon Rekognition. |

## Supported Indian DISCOMs

Rates mirrored from [`backend/shared/tariffs.json`](backend/shared/tariffs.json):

| Code | Provider | State | Slab Range (`₹`/unit) | Fixed Charge / kW | Electricity Duty |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `UPPCL_URBAN` | UPPCL Urban Domestic (LMV-1, FY 2026-27) | Uttar Pradesh | ₹5.50–₹6.50 (`0–150`, `151–300`, `301+`) | ₹110 | 5% |
| `UPPCL_RURAL` | UPPCL Rural Metered Domestic (LMV-1, FY 2026-27) | Uttar Pradesh | ₹3.35–₹5.50 (`0–100`, `101–150`, `151–300`, `301+`) | ₹90 | 5% |
| `DELHI_DOMESTIC` | Delhi Domestic (BSES / TPDDL) | Delhi | ₹3.00–₹8.00 (`0–200`, `201–400`, `401–800`, `801–1200`, `1201+`) | ₹50 | 5% |
| `BESCOM_KARNATAKA` | BESCOM Domestic (LT-1, FY 2026-27) | Karnataka | ₹4.75–₹7.00 (`0–100`, `101–200`, `201+`) | ₹150 | 5% |
| `MSEDCL_MAHARASHTRA` | MSEDCL Maharashtra Domestic (LT-1) | Maharashtra | ₹4.71–₹16.64 (`0–100`, `101–300`, `301–500`, `501+`) | ₹125 | 16% |

## API Endpoints

All endpoints accept an optional `X-User-Id` header (defaults to `demo-user`).

| Method & Path | Key Fields | Purpose |
| :--- | :--- | :--- |
| `GET /dashboard` | — | Returns user profile, recent readings, latest projection, and `supportedDiscoms`. |
| `POST /profile` | `discom`, `sanctionedLoadKw`, `cycleStartDay`, `cycleStartKwh`, `alertEmail` | Saves tariff profile and billing-cycle starting meter reading. |
| `POST /upload-url` | `contentType` (`image/jpeg` or `image/png`) | Generates a short-lived S3 presigned `PUT` URL and `s3Key`. |
| `POST /readings/scan` | `s3Key` + optional `previewOnly`, or `manualKwh` | Extracts digits via Amazon Rekognition (`previewOnly: true` skips DB write/SNS), or saves a verified/manual reading, computes the cycle projection, and publishes SNS alerts on higher-slab projections. |

## Local & AWS Deployment Quick Start

### Backend (AWS SAM, Python 3.13)

```bash
# Run unit tests
PYTHONPATH=backend python -m unittest discover -s backend/tests -v

# Validate, build, and deploy to ap-south-1
sam validate
sam build
sam deploy --guided --parameter-overrides AlertEmail="you@example.com"
```

> Confirm the Amazon SNS subscription email sent to your inbox so live higher-slab alerts arrive during your demo.

### Frontend (React + Vite + Tailwind CSS)

```bash
cd frontend
cp .env.example .env
# Set VITE_API_BASE_URL in frontend/.env to your deployed ApiEndpoint output
npm ci
npm run dev      # Local dev server
npm run build    # Production build (dist/)
```

Connect the repository to **AWS Amplify** with `frontend` as the app root and set `VITE_API_BASE_URL` as an Amplify environment variable.

## AI Coding Tools Disclosure

- **Google Gemini** — architecture planning, AWS SAM scaffolding, and Lambda/tariff logic.
- **Antigravity** — frontend implementation, iterative UI/UX refinement, accessibility fixes, and testing.
