import json
import random
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"

ZONES = [
    {"zone_name": "Gulshan", "lat": 23.7925, "lng": 90.4078, "weight": "High"},
    {"zone_name": "Banani", "lat": 23.7937, "lng": 90.4066, "weight": "High"},
    {"zone_name": "Dhanmondi", "lat": 23.7461, "lng": 90.3742, "weight": "High"},
    {"zone_name": "Mohammadpur", "lat": 23.7656, "lng": 90.3588, "weight": "Medium"},
    {"zone_name": "Mirpur", "lat": 23.8067, "lng": 90.3686, "weight": "Medium"},
    {"zone_name": "Uttara", "lat": 23.8759, "lng": 90.3795, "weight": "Medium"},
    {"zone_name": "Bashundhara R/A", "lat": 23.8154, "lng": 90.4253, "weight": "High"},
    {"zone_name": "Old Dhaka (Lalbagh)", "lat": 23.7188, "lng": 90.3880, "weight": "Low"},
    {"zone_name": "Wari", "lat": 23.7167, "lng": 90.4117, "weight": "Low"},
    {"zone_name": "Jatrabari", "lat": 23.7104, "lng": 90.4331, "weight": "Medium"},
]

WEIGHTS = {"High": 1.6, "Medium": 1.0, "Low": 0.5}


def pick_hour() -> int:
    r = random.random()
    if r < 0.35:
        return random.choice([12, 13])
    if r < 0.70:
        return random.choice([19, 20, 21])
    return random.choice([9, 10, 11, 14, 15, 16, 17, 18])


def jitter(lat: float, lng: float) -> tuple[float, float]:
    return lat + random.uniform(-0.0135, 0.0135), lng + random.uniform(-0.0135, 0.0135)


def daily_volume(d: date, live: bool = False) -> int:
    if live:
        return 160
    base = random.randint(120, 180)
    if d.weekday() == 4:
        return int(base * 1.4)
    if d.weekday() == 5:
        return int(base * 1.2)
    return base


def make_orders(days: int = 45) -> tuple[pd.DataFrame, pd.DataFrame]:
    random.seed(7)
    today = date.today()
    start = today - timedelta(days=days)
    zone_weights = [WEIGHTS[z["weight"]] for z in ZONES]
    rows = []
    order_no = 1

    for offset in range(days + 1):
        d = start + timedelta(days=offset)
        live = offset == days
        for _ in range(daily_volume(d, live)):
            zone = random.choices(ZONES, weights=zone_weights, k=1)[0]
            lat, lng = jitter(zone["lat"], zone["lng"])
            hour = pick_hour()
            window_start = random.randint(9, 19)
            rows.append(
                {
                    "order_id": f"ORD-{order_no:06d}",
                    "zone_name": zone["zone_name"],
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "package_weight_kg": round(random.uniform(0.5, 8.0), 2),
                    "order_date": d.isoformat(),
                    "order_hour": hour,
                    "time_window_start": f"{window_start:02d}:00",
                    "time_window_end": f"{window_start + 2:02d}:00",
                }
            )
            order_no += 1

    df = pd.DataFrame(rows)
    return df[df.order_date < today.isoformat()], df[df.order_date == today.isoformat()]


def main() -> None:
    DATA.mkdir(exist_ok=True)
    history, today = make_orders()
    history.to_csv(DATA / "orders_history.csv", index=False)
    today.to_csv(DATA / "orders_today.csv", index=False)
    (DATA / "dhaka_zones.json").write_text(json.dumps(ZONES, indent=2), encoding="utf-8")
    print(history.groupby("zone_name").size().sort_values(ascending=False).head())
    print({"history_orders": len(history), "today_orders": len(today)})


if __name__ == "__main__":
    main()
