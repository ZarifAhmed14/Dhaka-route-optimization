import hashlib
import io
import json
import secrets
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

import numpy as np
import pandas as pd
import requests

from dhaka_optimizer.config import DATA_DIR, DEPOT, DISPATCH_DB, TOMTOM_API_KEY
from dhaka_optimizer.routing.geo import haversine_km

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_ROWS = 1000
DHAKA_BOUNDS = (23.65, 23.95, 90.25, 90.55)
TARGET_FIELDS = [
    "order_id", "address", "customer_name", "phone", "weight_kg",
    "time_start", "time_end", "service_min", "priority",
]
ALIASES = {
    "order_id": {"order_id", "order id", "id", "ref", "reference", "invoice", "tracking_id"},
    "address": {"address", "delivery address", "customer address", "location"},
    "customer_name": {"customer", "customer name", "name"},
    "phone": {"phone", "mobile", "customer phone"},
    "weight_kg": {"weight", "weight kg", "weight_kg", "package weight"},
    "time_start": {"time start", "time_start", "window start", "from"},
    "time_end": {"time end", "time_end", "window end", "to"},
    "service_min": {"service min", "service_min", "service time"},
    "priority": {"priority"},
}


def db() -> sqlite3.Connection:
    con = sqlite3.connect(DISPATCH_DB)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS imports (
          id TEXT PRIMARY KEY, filename TEXT NOT NULL, headers_json TEXT NOT NULL,
          rows_json TEXT NOT NULL, mapping_json TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY, import_id TEXT NOT NULL, external_id TEXT NOT NULL,
          address TEXT NOT NULL, customer_name TEXT, phone TEXT, weight_kg REAL,
          time_start TEXT, time_end TEXT, service_min INTEGER NOT NULL,
          priority TEXT, lat REAL, lng REAL, geocode_label TEXT,
          geocode_source TEXT NOT NULL, needs_review INTEGER NOT NULL,
          FOREIGN KEY(import_id) REFERENCES imports(id)
        );
        CREATE TABLE IF NOT EXISTS runs (
          id TEXT PRIMARY KEY, import_id TEXT NOT NULL, departure_at TEXT NOT NULL,
          result_json TEXT NOT NULL, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS route_links (
          token_hash TEXT PRIMARY KEY, run_id TEXT NOT NULL, route_index INTEGER NOT NULL,
          status_json TEXT NOT NULL, expires_at TEXT NOT NULL
        );
        """
    )
    return con


def parse_upload(filename: str, content: bytes) -> tuple[list[str], list[dict]]:
    if not content or len(content) > MAX_UPLOAD_BYTES:
        raise ValueError("File must be between 1 byte and 5 MB")
    suffix = Path(filename).suffix.lower()
    if suffix == ".csv":
        frame = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False)
    elif suffix == ".xlsx":
        frame = pd.read_excel(io.BytesIO(content), dtype=str, keep_default_na=False, engine="openpyxl")
    else:
        raise ValueError("Only .csv and .xlsx files are accepted")
    if frame.empty or len(frame) > MAX_ROWS:
        raise ValueError(f"File must contain 1 to {MAX_ROWS} orders")
    headers = [str(c).strip()[:100] for c in frame.columns]
    if len(set(headers)) != len(headers) or any(not h for h in headers):
        raise ValueError("Column names must be unique and non-empty")
    frame.columns = headers
    rows = [{k: str(v).strip()[:500] for k, v in row.items()} for row in frame.to_dict("records")]
    return headers, rows


def infer_mapping(headers: list[str]) -> dict[str, str]:
    normalized = {h.lower().replace("-", "_"): h for h in headers}
    out = {}
    for target, aliases in ALIASES.items():
        for key, original in normalized.items():
            if key.replace("_", " ") in aliases or key in aliases:
                out[target] = original
                break
    return out


def create_import(filename: str, content: bytes) -> dict:
    headers, rows = parse_upload(filename, content)
    import_id = str(uuid4())
    with db() as con:
        con.execute(
            "INSERT INTO imports VALUES (?, ?, ?, ?, NULL, ?)",
            (import_id, Path(filename).name[:200], json.dumps(headers), json.dumps(rows), datetime.now(timezone.utc).isoformat()),
        )
    return {"id": import_id, "filename": Path(filename).name, "headers": headers, "row_count": len(rows), "inferred_mapping": infer_mapping(headers), "sample": rows[:3]}


def _fallback_geocode(address: str) -> dict:
    zones = json.loads((DATA_DIR / "dhaka_zones.json").read_text(encoding="utf-8"))
    match = next((z for z in zones if z["zone_name"].lower().split(" (")[0] in address.lower()), None)
    if not match:
        return {"lat": None, "lng": None, "label": "Address needs a map pin", "source": "manual", "needs_review": True}
    digest = hashlib.sha256(address.encode()).digest()
    jitter_lat = (digest[0] / 255 - 0.5) * 0.006
    jitter_lng = (digest[1] / 255 - 0.5) * 0.006
    return {"lat": match["lat"] + jitter_lat, "lng": match["lng"] + jitter_lng, "label": match["zone_name"], "source": "area_estimate", "needs_review": True}


def geocode(address: str) -> dict:
    if not TOMTOM_API_KEY:
        return _fallback_geocode(address)
    url = f"https://api.tomtom.com/search/2/geocode/{quote(address + ', Bangladesh', safe='')}.json"
    response = requests.get(url, params={"key": TOMTOM_API_KEY, "countrySet": "BD", "limit": 3}, timeout=10)
    response.raise_for_status()
    results = response.json().get("results", [])
    if not results:
        return {"lat": None, "lng": None, "label": "No match", "source": "tomtom", "needs_review": True}
    best = results[0]
    pos = best["position"]
    in_dhaka = DHAKA_BOUNDS[0] <= pos["lat"] <= DHAKA_BOUNDS[1] and DHAKA_BOUNDS[2] <= pos["lon"] <= DHAKA_BOUNDS[3]
    return {
        "lat": pos["lat"], "lng": pos["lon"],
        "label": best.get("address", {}).get("freeformAddress", address),
        "source": "tomtom", "needs_review": not in_dhaka or float(best.get("score", 0)) < 0.8,
    }


def apply_mapping(import_id: str, mapping: dict[str, str], default_service_min: int = 5) -> list[dict]:
    if not {"order_id", "address"}.issubset(mapping):
        raise ValueError("Order ID and address mappings are required")
    with db() as con:
        record = con.execute("SELECT * FROM imports WHERE id = ?", (import_id,)).fetchone()
        if not record:
            raise KeyError(import_id)
        headers, rows = json.loads(record["headers_json"]), json.loads(record["rows_json"])
        if any(source not in headers or target not in TARGET_FIELDS for target, source in mapping.items()):
            raise ValueError("Mapping contains an unknown field or column")
        addresses = [row[mapping["address"]].strip() for row in rows]
        with ThreadPoolExecutor(max_workers=8) as pool:
            geocoded = list(pool.map(geocode, addresses))
        con.execute("DELETE FROM orders WHERE import_id = ?", (import_id,))
        seen = set()
        for row, found in zip(rows, geocoded):
            external_id, address = row[mapping["order_id"]].strip(), row[mapping["address"]].strip()
            if not external_id or external_id in seen or not address:
                raise ValueError("Every order needs a unique ID and non-empty address")
            seen.add(external_id)
            value = lambda key, default="": row.get(mapping.get(key, ""), default).strip()
            try:
                weight = float(value("weight_kg") or 1)
                service = int(float(value("service_min") or default_service_min))
            except ValueError as exc:
                raise ValueError(f"Invalid weight or service time for {external_id}") from exc
            if not 0 < weight <= 100 or not 1 <= service <= 120:
                raise ValueError(f"Weight or service time is outside limits for {external_id}")
            con.execute(
                "INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (str(uuid4()), import_id, external_id, address, value("customer_name"), value("phone"), weight,
                 value("time_start"), value("time_end"), service, value("priority"), found["lat"], found["lng"],
                 found["label"], found["source"], int(found["needs_review"])),
            )
        con.execute("UPDATE imports SET mapping_json = ? WHERE id = ?", (json.dumps(mapping), import_id))
    return list_orders(import_id)


def list_orders(import_id: str) -> list[dict]:
    with db() as con:
        rows = con.execute("SELECT * FROM orders WHERE import_id = ? ORDER BY rowid", (import_id,)).fetchall()
    return [dict(row) | {"needs_review": bool(row["needs_review"])} for row in rows]


def update_order(order_id: str, lat: float, lng: float, address: str | None = None) -> dict:
    if not (DHAKA_BOUNDS[0] <= lat <= DHAKA_BOUNDS[1] and DHAKA_BOUNDS[2] <= lng <= DHAKA_BOUNDS[3]):
        raise ValueError("Pin must be inside the Dhaka pilot area")
    with db() as con:
        current = con.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not current:
            raise KeyError(order_id)
        con.execute(
            "UPDATE orders SET lat=?, lng=?, address=?, geocode_label=?, geocode_source='manual', needs_review=0 WHERE id=?",
            (lat, lng, address or current["address"], address or current["address"], order_id),
        )
        row = con.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return dict(row) | {"needs_review": False}


def _fallback_matrix(points: list[tuple[float, float]]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    n = len(points)
    distances = np.zeros((n, n), dtype=int)
    durations = np.zeros((n, n), dtype=int)
    for i, origin in enumerate(points):
        for j, destination in enumerate(points):
            km = haversine_km(origin, destination) * 1.35
            distances[i, j] = round(km * 1000)
            durations[i, j] = round(km / 22 * 3600)
    return distances, durations, np.zeros((n, n), dtype=int)


def travel_matrix(points: list[tuple[float, float]], departure_at: str) -> tuple[np.ndarray, np.ndarray, np.ndarray, str]:
    if not TOMTOM_API_KEY:
        distance, duration, delay = _fallback_matrix(points)
        return distance, duration, delay, "estimated_no_traffic"
    locations = [{"point": {"latitude": lat, "longitude": lng}} for lat, lng in points]
    departure = datetime.fromisoformat(departure_at.replace("Z", "+00:00"))
    traffic = "live" if departure <= datetime.now(departure.tzinfo or timezone.utc) + timedelta(hours=3) else "historical"
    body = {"origins": locations, "destinations": locations, "options": {"departAt": departure_at, "routeType": "fastest", "traffic": traffic, "travelMode": "car"}}
    endpoint = "https://api.tomtom.com/routing/matrix/2"
    response = requests.post(endpoint if len(points) <= 10 else f"{endpoint}/async", params={"key": TOMTOM_API_KEY}, json=body, timeout=45)
    response.raise_for_status()
    payload = response.json()
    if len(points) > 10:
        job_id = payload["jobId"]
        for _ in range(24):
            time.sleep(2)
            status = requests.get(f"{endpoint}/async/{job_id}", params={"key": TOMTOM_API_KEY}, timeout=10)
            status.raise_for_status()
            state = status.json()["state"]
            if state == "Completed":
                break
            if state == "Failed":
                raise ValueError("TomTom traffic matrix failed")
        else:
            raise ValueError("TomTom traffic matrix timed out")
        result = requests.get(f"{endpoint}/async/{job_id}/result", params={"key": TOMTOM_API_KEY}, headers={"Accept-Encoding": "gzip"}, timeout=45)
        result.raise_for_status()
        payload = result.json()
    data = payload["data"]
    n = len(points)
    distances, durations, delays = (np.zeros((n, n), dtype=int) for _ in range(3))
    for cell in data:
        summary = cell.get("routeSummary")
        if not summary:
            raise ValueError("TomTom could not route one or more addresses")
        i, j = cell["originIndex"], cell["destinationIndex"]
        distances[i, j] = summary["lengthInMeters"]
        durations[i, j] = summary["travelTimeInSeconds"]
        delays[i, j] = summary.get("trafficDelayInSeconds", 0)
    return distances, durations, delays, f"tomtom_{traffic}_traffic"


def _route_geometry(points: list[tuple[float, float]], departure_at: str) -> dict:
    if not TOMTOM_API_KEY:
        return {"type": "LineString", "coordinates": [[lng, lat] for lat, lng in points]}
    locations = ":".join(f"{lat},{lng}" for lat, lng in points)
    url = f"https://api.tomtom.com/routing/1/calculateRoute/{locations}/json"
    response = requests.get(url, params={"key": TOMTOM_API_KEY, "traffic": "true", "departAt": departure_at, "routeType": "fastest"}, timeout=20)
    response.raise_for_status()
    route = response.json()["routes"][0]
    coordinates = [[p["longitude"], p["latitude"]] for leg in route["legs"] for p in leg["points"]]
    return {"type": "LineString", "coordinates": coordinates}


def optimize(import_id: str, departure_at: str, vehicle_count: int, capacity_stops: int, driver_names: list[str]) -> dict:
    orders = list_orders(import_id)
    if not orders:
        raise ValueError("Import has no mapped orders")
    unresolved = [o["external_id"] for o in orders if o["lat"] is None or o["needs_review"]]
    if unresolved:
        raise ValueError(f"Review {len(unresolved)} address(es) before optimizing")
    if len(orders) > vehicle_count * capacity_stops:
        raise ValueError("Orders exceed configured fleet capacity")
    points = [(DEPOT["lat"], DEPOT["lng"])] + [(o["lat"], o["lng"]) for o in orders]
    distances, durations, delays, source = travel_matrix(points, departure_at)
    routes = _solve_routes(durations, vehicle_count, capacity_stops)
    departure = datetime.fromisoformat(departure_at.replace("Z", "+00:00"))
    output = []
    for route_index, nodes in enumerate(routes):
        if not nodes:
            continue
        seq = [0] + nodes + [0]
        elapsed = 0
        stops = []
        for previous, node in zip(seq, seq[1:]):
            elapsed += int(durations[previous, node])
            if node:
                order = orders[node - 1]
                eta = departure + timedelta(seconds=elapsed)
                stops.append({"id": order["id"], "order_id": order["external_id"], "address": order["address"], "customer_name": order["customer_name"], "phone": order["phone"], "lat": order["lat"], "lng": order["lng"], "eta": eta.isoformat(), "service_min": order["service_min"]})
                elapsed += order["service_min"] * 60
        output.append({
            "vehicle_id": route_index + 1,
            "driver_name": driver_names[route_index] if route_index < len(driver_names) and driver_names[route_index].strip() else f"Driver {route_index + 1}",
            "stops": stops, "stops_count": len(stops),
            "distance_km": round(sum(distances[a, b] for a, b in zip(seq, seq[1:])) / 1000, 1),
            "drive_time_min": round(sum(durations[a, b] for a, b in zip(seq, seq[1:])) / 60),
            "service_time_min": sum(s["service_min"] for s in stops),
            "traffic_delay_min": round(sum(delays[a, b] for a, b in zip(seq, seq[1:])) / 60),
            "capacity_utilization_pct": round(len(stops) / capacity_stops * 100),
            "route_geometry": _route_geometry([points[i] for i in seq], departure_at),
        })
    result = {"id": str(uuid4()), "import_id": import_id, "departure_at": departure_at, "depot": DEPOT, "routing_source": source, "traffic_available": source.startswith("tomtom"), "routes": output, "totals": {"orders": len(orders), "vehicles": len(output), "distance_km": round(sum(r["distance_km"] for r in output), 1), "drive_time_min": sum(r["drive_time_min"] for r in output), "traffic_delay_min": sum(r["traffic_delay_min"] for r in output)}}
    with db() as con:
        con.execute("INSERT INTO runs VALUES (?, ?, ?, ?, ?)", (result["id"], import_id, departure_at, json.dumps(result), datetime.now(timezone.utc).isoformat()))
    return result


def _solve_routes(durations: np.ndarray, vehicles: int, capacity: int) -> list[list[int]]:
    from ortools.constraint_solver import pywrapcp, routing_enums_pb2

    manager = pywrapcp.RoutingIndexManager(len(durations), vehicles, 0)
    routing = pywrapcp.RoutingModel(manager)
    transit = routing.RegisterTransitCallback(lambda a, b: int(durations[manager.IndexToNode(a), manager.IndexToNode(b)]))
    routing.SetArcCostEvaluatorOfAllVehicles(transit)
    demand = routing.RegisterUnaryTransitCallback(lambda index: 0 if manager.IndexToNode(index) == 0 else 1)
    routing.AddDimensionWithVehicleCapacity(demand, 0, [capacity] * vehicles, True, "Capacity")
    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.FromSeconds(8)
    solution = routing.SolveWithParameters(params)
    if not solution:
        raise ValueError("No feasible route plan found")
    out = []
    for vehicle in range(vehicles):
        index, route = routing.Start(vehicle), []
        while not routing.IsEnd(index):
            node = manager.IndexToNode(index)
            if node:
                route.append(node)
            index = solution.Value(routing.NextVar(index))
        out.append(route)
    return out


def publish(run_id: str, base_url: str) -> list[dict]:
    with db() as con:
        record = con.execute("SELECT result_json FROM runs WHERE id = ?", (run_id,)).fetchone()
        if not record:
            raise KeyError(run_id)
        result = json.loads(record["result_json"])
        links = []
        expires = datetime.now(timezone.utc) + timedelta(hours=24)
        for index, route in enumerate(result["routes"]):
            token = secrets.token_urlsafe(32)
            con.execute("INSERT INTO route_links VALUES (?, ?, ?, '{}', ?)", (hashlib.sha256(token.encode()).hexdigest(), run_id, index, expires.isoformat()))
            links.append({"driver_name": route["driver_name"], "url": f"{base_url.rstrip('/')}/r/{token}", "expires_at": expires.isoformat()})
    return links


def driver_route(token: str) -> dict:
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    with db() as con:
        link = con.execute("SELECT * FROM route_links WHERE token_hash = ?", (token_hash,)).fetchone()
        if not link or datetime.fromisoformat(link["expires_at"]) < datetime.now(timezone.utc):
            raise KeyError(token)
        run = con.execute("SELECT result_json FROM runs WHERE id = ?", (link["run_id"],)).fetchone()
    result = json.loads(run["result_json"])
    route = result["routes"][link["route_index"]]
    return {"run_id": result["id"], "departure_at": result["departure_at"], "depot": result["depot"], "route": route, "statuses": json.loads(link["status_json"]), "expires_at": link["expires_at"]}


def set_stop_status(token: str, stop_id: str, status: str) -> dict:
    if status not in {"delivered", "failed"}:
        raise ValueError("Status must be delivered or failed")
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    route = driver_route(token)
    if stop_id not in {s["id"] for s in route["route"]["stops"]}:
        raise KeyError(stop_id)
    statuses = route["statuses"]
    statuses[stop_id] = {"status": status, "at": datetime.now(timezone.utc).isoformat()}
    with db() as con:
        con.execute("UPDATE route_links SET status_json = ? WHERE token_hash = ?", (json.dumps(statuses), token_hash))
    return statuses[stop_id]
