import pandas as pd

from dhaka_optimizer.config import DEPOT
from dhaka_optimizer.routing.geo import angle_from, haversine_km


def _route_distance(points: list[tuple[float, float]]) -> float:
    depot = (DEPOT["lat"], DEPOT["lng"])
    total = 0.0
    current = depot
    unvisited = points[:]
    while unvisited:
        nxt = min(unvisited, key=lambda p: haversine_km(current, p))
        total += haversine_km(current, nxt) * 1.35
        current = nxt
        unvisited.remove(nxt)
    return total + haversine_km(current, depot) * 1.35


def baseline_routes(orders: pd.DataFrame, vehicles: int = 8) -> list[dict]:
    depot = (DEPOT["lat"], DEPOT["lng"])
    df = orders.copy()
    df["angle"] = [angle_from(depot, (r.lat, r.lng)) for r in df.itertuples()]
    df = df.sort_values("angle")
    size = (len(df) + vehicles - 1) // vehicles
    chunks = [df.iloc[i * size : (i + 1) * size] for i in range(vehicles)]
    routes = []
    for vehicle_id, chunk in enumerate(chunks, start=1):
        points = [(r.lat, r.lng) for r in chunk.itertuples()]
        km = _route_distance(points) if points else 0.0
        routes.append(
            {
                "vehicle_id": vehicle_id,
                "stops_count": len(points),
                "distance_km": round(km, 2),
                "duration_min": round(km / 22 * 60, 1),
            }
        )
    return routes


def baseline_summary(orders: pd.DataFrame, vehicles: int = 8) -> dict:
    routes = baseline_routes(orders, vehicles)
    return {
        "total_distance_km": round(sum(r["distance_km"] for r in routes), 2),
        "total_duration_min": round(sum(r["duration_min"] for r in routes), 1),
        "vehicles_used": sum(1 for r in routes if r["stops_count"]),
    }
