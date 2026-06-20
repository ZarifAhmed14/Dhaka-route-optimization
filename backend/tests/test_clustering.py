import pandas as pd

from dhaka_optimizer.clustering.dbscan_compare import cluster_day
from dhaka_optimizer.clustering.h3_zones import h3_cell


def test_h3_cell_is_deterministic():
    assert h3_cell(23.7644, 90.3938) == h3_cell(23.7644, 90.3938)


def test_dbscan_finds_toy_cluster(tmp_path):
    path = tmp_path / "orders.csv"
    pd.DataFrame(
        [
            {"lat": 23.7000, "lng": 90.4000},
            {"lat": 23.7001, "lng": 90.4001},
            {"lat": 23.7002, "lng": 90.4002},
            {"lat": 23.7003, "lng": 90.4003},
            {"lat": 23.7004, "lng": 90.4004},
        ]
    ).to_csv(path, index=False)
    clustered, note = cluster_day(str(path))
    assert set(clustered["dbscan_cluster"]) == {0}
    assert "H3" in note
