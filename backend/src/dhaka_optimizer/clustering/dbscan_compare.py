import numpy as np
import pandas as pd
from sklearn.cluster import DBSCAN

EARTH_KM = 6371.0

COMPARISON_NOTE = """
DBSCAN finds organic dense pockets that may cross neighborhood labels. H3 keeps
stable grid cells, which is better for repeatable dashboards and forecasting.
Use DBSCAN for exploration; use H3 for operations.
""".strip()


def cluster_day(path: str) -> tuple[pd.DataFrame, str]:
    df = pd.read_csv(path)
    coords = np.radians(df[["lat", "lng"]].to_numpy())
    labels = DBSCAN(eps=0.8 / EARTH_KM, min_samples=5, metric="haversine").fit_predict(coords)
    df["dbscan_cluster"] = labels
    return df, COMPARISON_NOTE
