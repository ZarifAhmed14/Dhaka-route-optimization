import pandas as pd
import h3

from dhaka_optimizer.config import DATA_DIR

RESOLUTION = 8


def h3_cell(lat: float, lng: float, resolution: int = RESOLUTION) -> str:
    fn = getattr(h3, "latlng_to_cell", None) or getattr(h3, "geo_to_h3")
    return fn(lat, lng, resolution)


def h3_center(cell: str) -> tuple[float, float]:
    fn = getattr(h3, "cell_to_latlng", None) or getattr(h3, "h3_to_geo")
    return fn(cell)


def aggregate_zones(path=DATA_DIR / "orders_history.csv") -> pd.DataFrame:
    df = pd.read_csv(path)
    df["h3_index"] = [h3_cell(r.lat, r.lng) for r in df.itertuples()]
    days = df["order_date"].nunique()
    agg = df.groupby("h3_index").agg(total_orders_45d=("order_id", "count")).reset_index()
    agg["avg_daily_orders"] = agg["total_orders_45d"] / days
    centers = agg["h3_index"].map(h3_center)
    agg["centroid_lat"] = [c[0] for c in centers]
    agg["centroid_lng"] = [c[1] for c in centers]
    agg["demand_level"] = pd.qcut(
        agg["total_orders_45d"].rank(method="first"),
        3,
        labels=["low", "medium", "high"],
    ).astype(str)
    return agg


def get_demand_heatmap(start_date: str | None = None, end_date: str | None = None) -> list[dict]:
    df = pd.read_csv(DATA_DIR / "orders_history.csv")
    if start_date:
        df = df[df["order_date"] >= start_date]
    if end_date:
        df = df[df["order_date"] <= end_date]
    df["h3_index"] = [h3_cell(r.lat, r.lng) for r in df.itertuples()]
    out = df.groupby("h3_index").size().reset_index(name="order_count")
    centers = out["h3_index"].map(h3_center)
    out["centroid_lat"] = [c[0] for c in centers]
    out["centroid_lng"] = [c[1] for c in centers]
    out["demand_level"] = pd.qcut(
        out["order_count"].rank(method="first"), 3, labels=["low", "medium", "high"]
    ).astype(str)
    return out.to_dict("records")
