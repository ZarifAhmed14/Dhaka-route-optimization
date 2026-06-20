# Dhaka Delivery Route Optimizer

Decision-support API for a Dhaka SME delivery operator. It simulates daily orders, groups demand by H3 zone, compares a naive delivery plan against a CVRP optimizer, and reports savings in business terms: km, minutes, vehicles, and forecast error.

```text
synthetic orders -> H3 zones -> distance matrix -> CVRP -> cached JSON -> FastAPI
```

## V1 Scope

- 160 live orders, because 8 vehicles x 25 stops = 200 max capacity.
- Local distance fallback by default. Set `USE_OSRM=true` for real OSRM.
- Simple weekday-average forecast. Prophet/Supabase are V2.
- `/simulate` returns a fast estimate, not a full live re-optimization.

## Run

```powershell
cd D:\dhaka-route-optimizer
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python data\generate_orders.py
pytest
uvicorn dhaka_optimizer.api.main:app --reload --app-dir src
```

Open:

- `http://127.0.0.1:8000/zones`
- `http://127.0.0.1:8000/routes/comparison`
- `http://127.0.0.1:8000/kpis`

## Results

Latest local run:

| Plan | Distance km | Duration min | Vehicles |
|---|---:|---:|---:|
| Naive | 239.94 | 654.3 | 8 |
| Optimized | 201.41 | 548.1 | 7 |

Savings: 16.1% distance, 16.2% duration, 1 vehicle. Forecast MAPE: 46.2%.

The API writes cached route output under `data/cache`.

## Security Notes

- No secrets committed. `.env.example` only.
- API validates `/simulate` input bounds.
- Security headers are set.
- CORS is open for local demos only; restrict it before deployment.
