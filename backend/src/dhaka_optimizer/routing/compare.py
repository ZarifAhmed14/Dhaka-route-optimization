import json
from datetime import date

import pandas as pd

from dhaka_optimizer.config import CACHE_DIR, DATA_DIR
from dhaka_optimizer.routing.naive_baseline import baseline_summary
from dhaka_optimizer.routing.vrp_solver import optimized_summary, solve_cvrp


def compare_baseline_vs_optimized(run_date: str | None = None) -> dict:
    run_date = run_date or date.today().isoformat()
    cache = CACHE_DIR / f"comparison_{run_date}.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))

    orders = pd.read_csv(DATA_DIR / "orders_today.csv")
    naive = baseline_summary(orders)
    routes = solve_cvrp(orders)
    optimized = optimized_summary(routes)
    result = {
        "date": run_date,
        "naive": naive,
        "optimized": optimized,
        "savings": {
            "distance_pct": round((naive["total_distance_km"] - optimized["total_distance_km"]) / naive["total_distance_km"] * 100, 1),
            "duration_pct": round((naive["total_duration_min"] - optimized["total_duration_min"]) / naive["total_duration_min"] * 100, 1),
            "vehicles_saved": naive["vehicles_used"] - optimized["vehicles_used"],
        },
        "routes": routes,
    }
    cache.write_text(json.dumps(result, indent=2), encoding="utf-8")
    return result
