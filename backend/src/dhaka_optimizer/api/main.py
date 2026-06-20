from datetime import date

import pandas as pd
import requests
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from dhaka_optimizer.api.schemas import (
    Comparison, DispatchRun, ImportMapping, OrderCorrection, SimulateOrder, StopStatus, Zone,
)
from dhaka_optimizer.clustering.h3_zones import get_demand_heatmap
from dhaka_optimizer.config import DATA_DIR
from dhaka_optimizer.forecasting.demand_forecast import forecast_next_7_days
from dhaka_optimizer.routing.compare import compare_baseline_vs_optimized
from dhaka_optimizer.dispatch import (
    apply_mapping, create_import, driver_route, list_orders, optimize, publish, set_stop_status, update_order,
)

app = FastAPI(title="Dhaka Delivery Optimizer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["GET", "POST", "PUT", "PATCH"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


def fail(exc: Exception):
    if isinstance(exc, KeyError):
        raise HTTPException(status_code=404, detail="Resource not found") from exc
    if isinstance(exc, ValueError):
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if isinstance(exc, requests.RequestException):
        raise HTTPException(status_code=502, detail="Routing provider unavailable") from exc
    raise HTTPException(status_code=500, detail="Unexpected server error") from exc


@app.post("/imports")
async def upload_orders(file: UploadFile = File(...)):
    try:
        content = await file.read(5 * 1024 * 1024 + 1)
        return create_import(file.filename or "orders.csv", content)
    except Exception as exc:
        fail(exc)


@app.put("/imports/{import_id}/mapping")
def map_import(import_id: str, body: ImportMapping):
    try:
        return apply_mapping(import_id, body.mapping, body.default_service_min)
    except Exception as exc:
        fail(exc)


@app.get("/imports/{import_id}/orders")
def import_orders(import_id: str):
    return list_orders(import_id)


@app.patch("/orders/{order_id}")
def correct_order(order_id: str, body: OrderCorrection):
    try:
        return update_order(order_id, body.lat, body.lng, body.address)
    except Exception as exc:
        fail(exc)


@app.post("/dispatch-runs")
def create_dispatch_run(body: DispatchRun):
    try:
        return optimize(body.import_id, body.departure_at, body.vehicle_count, body.capacity_stops, body.driver_names)
    except Exception as exc:
        fail(exc)


@app.post("/dispatch-runs/{run_id}/publish")
def publish_dispatch(run_id: str, request: Request):
    try:
        return publish(run_id, str(request.base_url).rstrip("/"))
    except Exception as exc:
        fail(exc)


@app.get("/driver-routes/{token}")
def get_driver_route(token: str):
    try:
        return driver_route(token)
    except Exception as exc:
        fail(exc)


@app.post("/driver-routes/{token}/stops/{stop_id}")
def update_stop_status(token: str, stop_id: str, body: StopStatus):
    try:
        return set_stop_status(token, stop_id, body.status)
    except Exception as exc:
        fail(exc)


@app.get("/zones", response_model=list[Zone])
def zones():
    return get_demand_heatmap()


@app.get("/zones/{h3_index}/forecast")
def zone_forecast(h3_index: str):
    data = forecast_next_7_days()
    return {
        "forecasts": [r for r in data["forecasts"] if r["h3_index"] == h3_index],
        "metrics": [r for r in data["metrics"] if r["h3_index"] == h3_index],
    }


@app.get("/routes/comparison", response_model=Comparison)
def route_comparison(run_date: date | None = None):
    return compare_baseline_vs_optimized(run_date.isoformat() if run_date else None)


@app.get("/routes/optimized")
def optimized_routes(run_date: date | None = None):
    return compare_baseline_vs_optimized(run_date.isoformat() if run_date else None)["routes"]


@app.post("/simulate")
def simulate(order: SimulateOrder):
    current = compare_baseline_vs_optimized()
    orders = pd.read_csv(DATA_DIR / "orders_today.csv")
    if len(orders) >= 200:
        return {"accepted": False, "reason": "fleet_capacity_full", "current": current["optimized"]}
    # ponytail: estimate by average optimized stop cost; re-solve per affected route when live speed matters.
    per_stop = current["optimized"]["total_distance_km"] / max(len(orders), 1)
    return {
        "accepted": True,
        "updated_routes": current["routes"],
        "delta": {
            "distance_km_change": round(per_stop, 2),
            "duration_min_change": round(per_stop / 22 * 60, 1),
        },
    }


@app.get("/kpis")
def kpis():
    comparison = compare_baseline_vs_optimized()
    forecast = forecast_next_7_days()
    avg_mape = sum(m["mape"] for m in forecast["metrics"]) / max(len(forecast["metrics"]), 1)
    return {
        "distance_saved_km": round(
            comparison["naive"]["total_distance_km"] - comparison["optimized"]["total_distance_km"], 2
        ),
        "distance_saved_pct": comparison["savings"]["distance_pct"],
        "vehicles_saved": comparison["savings"]["vehicles_saved"],
        "avg_forecast_mape": round(avg_mape, 1),
    }
