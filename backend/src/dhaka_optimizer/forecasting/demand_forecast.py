from datetime import date, timedelta

import pandas as pd

from dhaka_optimizer.config import DATA_DIR
from dhaka_optimizer.clustering.h3_zones import h3_cell


def forecast_next_7_days() -> dict:
    df = pd.read_csv(DATA_DIR / "orders_history.csv")
    df["h3_index"] = [h3_cell(r.lat, r.lng) for r in df.itertuples()]
    df["order_date"] = pd.to_datetime(df["order_date"])
    df["weekday"] = df["order_date"].dt.weekday
    daily = df.groupby(["h3_index", "order_date", "weekday"]).size().reset_index(name="orders")
    last7 = daily["order_date"].max() - pd.Timedelta(days=6)
    train, valid = daily[daily["order_date"] < last7], daily[daily["order_date"] >= last7]
    means = train.groupby(["h3_index", "weekday"])["orders"].mean()
    fallback = train.groupby("h3_index")["orders"].mean()

    metrics = []
    for cell, group in valid.groupby("h3_index"):
        preds = [means.get((cell, int(r.weekday)), fallback.get(cell, 0)) for r in group.itertuples()]
        mae = sum(abs(p - a) for p, a in zip(preds, group["orders"])) / len(group)
        mape = sum(abs(p - a) / max(a, 1) for p, a in zip(preds, group["orders"])) / len(group) * 100
        metrics.append({"h3_index": cell, "mae": round(mae, 2), "mape": round(mape, 1)})

    start = date.today() + timedelta(days=1)
    forecasts = []
    for cell in fallback.index:
        for i in range(7):
            d = start + timedelta(days=i)
            forecasts.append(
                {
                    "h3_index": cell,
                    "forecast_date": d.isoformat(),
                    "predicted_orders": round(float(means.get((cell, d.weekday()), fallback[cell])), 1),
                    "model_used": "weekday_average",
                }
            )
    return {"forecasts": forecasts, "metrics": metrics}
