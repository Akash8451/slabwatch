# SlabWatch — Winter Electricity-Meter OCR & Tariff-Jump Forecaster

Built for **WeMakeDevs x AWS Winter Hacks** (`ap-south-1`).

## Quick Start (Backend)
```bash
# 1. Run local unit tests
cd backend
python -m unittest discover -s tests -v

# 2. Validate, build, and deploy to AWS ap-south-1
cd ..
sam validate
sam build
sam deploy --guided --parameter-overrides AlertEmail="your-email@example.com"
```
> Confirm the SNS subscription email that AWS sends to your inbox so live RED slab-jump alerts arrive during your demo.

## Quick Start (Frontend)
Copy the `ApiEndpoint` output from `sam deploy` into `frontend/.env`:
```env
VITE_API_BASE_URL=https://<your-api-id>.execute-api.ap-south-1.amazonaws.com/prod
```
Then scaffold/run the React + Vite frontend in `frontend/` and connect the GitHub repo to **AWS Amplify**.

## AI Coding Tools Used (Hackathon Disclosure)
- **Google Gemini** (architecture, PRD/AGENTS specification, AWS SAM template, and Python Lambda scaffolding)
- **Google Antigravity (Gemini Helium)** / **GitHub Copilot** (frontend iteration and testing)
