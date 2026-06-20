# Routewise Dhaka

Traffic-aware delivery planning for small logistics teams in Dhaka.

Dispatchers import customer orders from Excel or CSV, verify addresses, configure drivers and capacity, generate optimized multi-driver routes, and share secure route links through WhatsApp. Drivers can navigate each stop and record delivered or failed outcomes without installing an app.

![Dispatch workspace](docs/dispatch.png)

## What it does

- CSV and XLSX order import with automatic column matching
- Manual review for ambiguous columns and delivery addresses
- Dhaka geocoding with TomTom and an explicit no-traffic fallback
- Multi-vehicle route optimization with OR-Tools
- Capacity, departure time, driver, service-time, and delivery-window inputs
- Expiring mobile driver routes and WhatsApp sharing
- Delivery status timestamps

## Project structure

```text
frontend/  TanStack Start, React, Leaflet, Playwright
backend/   FastAPI, SQLite, pandas, OR-Tools
samples/   Import-ready mock Excel workbook
```

## Run locally

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn dhaka_optimizer.api.main:app --host 127.0.0.1 --port 8000 --app-dir src
```

### Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev -- --host 127.0.0.1 --port 5173
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

## Live traffic

Set `TOMTOM_API_KEY` in `backend/.env` for real geocoding and traffic-aware matrices. Without it, the application clearly labels routes as estimated and requires location review.

## Sample workbook

Use [`samples/routewise_dhaka_mock_orders.xlsx`](samples/routewise_dhaka_mock_orders.xlsx) to test the complete import workflow.

## Verification

```powershell
cd backend
$env:PYTHONPATH="$PWD\src"
pytest -q

cd ..\frontend
npm run build
npx playwright install chromium
npm run test:e2e
```

Before public deployment, add dispatcher authentication, HTTPS, backups, and provider quota monitoring.
