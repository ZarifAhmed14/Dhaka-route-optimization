import pandas as pd

from dhaka_optimizer.routing.vrp_solver import solve_cvrp


def test_solver_respects_capacity_and_assigns_all_orders(monkeypatch):
    orders = pd.DataFrame(
        [{"lat": 23.75 + i * 0.001, "lng": 90.39 + i * 0.001} for i in range(30)]
    )
    monkeypatch.setattr("dhaka_optimizer.routing.vrp_solver._ortools_routes", lambda *args: None)
    routes = solve_cvrp(orders, vehicles=2, capacity=15)
    assigned = [node for route in routes for node in route["stop_sequence"]]

    assert sorted(assigned) == list(range(1, 31))
    assert all(route["stops_count"] <= 15 for route in routes)
