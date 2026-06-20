import hashlib
import json
from pathlib import Path

import numpy as np
import requests

from dhaka_optimizer.config import CACHE_DIR, OSRM_BASE_URL, USE_OSRM
from dhaka_optimizer.routing.geo import haversine_km


def _cache_path(points: list[tuple[float, float]], kind: str) -> Path:
    raw = json.dumps(points, sort_keys=True).encode()
    return CACHE_DIR / f"{kind}_{hashlib.sha1(raw).hexdigest()}.json"


def _coords(points: list[tuple[float, float]]) -> str:
    return ";".join(f"{lng},{lat}" for lat, lng in points)


def _fallback_matrix(points: list[tuple[float, float]], speed_kmh: float = 22.0) -> tuple[np.ndarray, np.ndarray]:
    n = len(points)
    dist = np.zeros((n, n), dtype=int)
    dur = np.zeros((n, n), dtype=int)
    for i, a in enumerate(points):
        for j, b in enumerate(points):
            km = haversine_km(a, b) * 1.35
            dist[i, j] = int(km * 1000)
            dur[i, j] = int((km / speed_kmh) * 3600)
    return dist, dur


def get_matrices(points: list[tuple[float, float]]) -> tuple[np.ndarray, np.ndarray]:
    cache = _cache_path(points, "matrix")
    if cache.exists():
        data = json.loads(cache.read_text(encoding="utf-8"))
        return np.array(data["distances"]), np.array(data["durations"])

    if not USE_OSRM:
        distances, durations = _fallback_matrix(points)
    else:
        url = f"{OSRM_BASE_URL}/table/v1/driving/{_coords(points)}"
        r = requests.get(url, params={"annotations": "distance,duration"}, timeout=20)
        r.raise_for_status()
        data = r.json()
        distances = np.array(data["distances"], dtype=int)
        durations = np.array(data["durations"], dtype=int)

    cache.write_text(
        json.dumps({"distances": distances.tolist(), "durations": durations.tolist()}),
        encoding="utf-8",
    )
    return distances, durations


def get_distance_matrix(points: list[tuple[float, float]]) -> np.ndarray:
    return get_matrices(points)[0]


def get_duration_matrix(points: list[tuple[float, float]]) -> np.ndarray:
    return get_matrices(points)[1]


def get_route_geometry(ordered_points: list[tuple[float, float]]) -> dict:
    if not USE_OSRM or len(ordered_points) < 2:
        return {"type": "LineString", "coordinates": [[lng, lat] for lat, lng in ordered_points]}
    url = f"{OSRM_BASE_URL}/route/v1/driving/{_coords(ordered_points)}"
    r = requests.get(url, params={"geometries": "geojson", "overview": "full"}, timeout=20)
    r.raise_for_status()
    return r.json()["routes"][0]["geometry"]
