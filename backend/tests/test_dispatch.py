import io

import dhaka_optimizer.dispatch as dispatch


def test_csv_to_dispatch(tmp_path, monkeypatch):
    monkeypatch.setattr(dispatch, "DISPATCH_DB", tmp_path / "dispatch.db")
    uploaded = dispatch.create_import(
        "orders.csv",
        b"ref,delivery address\nA-1,Dhanmondi 27 Dhaka\nA-2,Banani 11 Dhaka\n",
    )
    assert uploaded["inferred_mapping"] == {"order_id": "ref", "address": "delivery address"}

    orders = dispatch.apply_mapping(uploaded["id"], uploaded["inferred_mapping"])
    assert len(orders) == 2
    assert all(order["needs_review"] for order in orders)

    for order in orders:
        dispatch.update_order(order["id"], order["lat"], order["lng"])
    monkeypatch.setattr(dispatch, "_solve_routes", lambda matrix, vehicles, capacity: [[1, 2]])
    result = dispatch.optimize(uploaded["id"], "2026-06-20T09:00:00+06:00", 1, 10, ["Rafiq"])
    assert result["totals"]["orders"] == 2
    assert result["routing_source"] == "estimated_no_traffic"
    assert result["routes"][0]["driver_name"] == "Rafiq"
