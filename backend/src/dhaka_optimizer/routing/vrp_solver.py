import pandas as pd

from dhaka_optimizer.config import DEPOT
from dhaka_optimizer.routing.geo import angle_from
from dhaka_optimizer.routing.osrm_client import get_matrices, get_route_geometry


def _greedy_routes(orders: pd.DataFrame, vehicles: int, capacity: int) -> list[list[int]]:
    depot = (DEPOT["lat"], DEPOT["lng"])
    df = orders.copy()
    df["_idx"] = range(1, len(df) + 1)
    df["angle"] = [angle_from(depot, (r.lat, r.lng)) for r in df.itertuples()]
    df = df.sort_values("angle")
    return [list(c["_idx"]) for c in [df.iloc[i * capacity : (i + 1) * capacity] for i in range(vehicles)]]


def solve_cvrp(orders: pd.DataFrame, vehicles: int = 8, capacity: int = 25) -> list[dict]:
    if len(orders) > vehicles * capacity:
        raise ValueError(f"{len(orders)} orders exceed fleet capacity {vehicles * capacity}")

    points = [(DEPOT["lat"], DEPOT["lng"])] + [(r.lat, r.lng) for r in orders.itertuples()]
    distances, durations = get_matrices(points)
    routes = _ortools_routes(distances, vehicles, capacity) or _greedy_routes(orders, vehicles, capacity)

    out = []
    for vehicle_id, node_ids in enumerate(routes, start=1):
        if not node_ids:
            continue
        seq = [0] + node_ids + [0]
        dist_m = sum(int(distances[a][b]) for a, b in zip(seq, seq[1:]))
        dur_s = sum(int(durations[a][b]) for a, b in zip(seq, seq[1:]))
        ordered = [points[i] for i in seq]
        out.append(
            {
                "vehicle_id": vehicle_id,
                "stop_sequence": node_ids,
                "route_geometry": get_route_geometry(ordered),
                "distance_km": round(dist_m / 1000, 2),
                "duration_min": round(dur_s / 60, 1),
                "stops_count": len(node_ids),
                "capacity_utilization_pct": round(len(node_ids) / capacity * 100, 1),
            }
        )
    return out


def _ortools_routes(distances, vehicles: int, capacity: int) -> list[list[int]] | None:
    try:
        from ortools.constraint_solver import pywrapcp, routing_enums_pb2
    except Exception:
        return None

    manager = pywrapcp.RoutingIndexManager(len(distances), vehicles, 0)
    routing = pywrapcp.RoutingModel(manager)

    def distance_cb(from_index, to_index):
        return int(distances[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)])

    transit = routing.RegisterTransitCallback(distance_cb)
    routing.SetArcCostEvaluatorOfAllVehicles(transit)

    def demand_cb(index):
        return 0 if manager.IndexToNode(index) == 0 else 1

    demand = routing.RegisterUnaryTransitCallback(demand_cb)
    routing.AddDimensionWithVehicleCapacity(demand, 0, [capacity] * vehicles, True, "Capacity")
    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.FromSeconds(10)
    solution = routing.SolveWithParameters(params)
    if not solution:
        return None

    routes = []
    for vehicle_id in range(vehicles):
        index = routing.Start(vehicle_id)
        route = []
        while not routing.IsEnd(index):
            node = manager.IndexToNode(index)
            if node:
                route.append(node)
            index = solution.Value(routing.NextVar(index))
        routes.append(route)
    return routes


def optimized_summary(routes: list[dict]) -> dict:
    return {
        "total_distance_km": round(sum(r["distance_km"] for r in routes), 2),
        "total_duration_min": round(sum(r["duration_min"] for r in routes), 1),
        "vehicles_used": len(routes),
    }
