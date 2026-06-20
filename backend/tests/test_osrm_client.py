import numpy as np

from dhaka_optimizer.routing import osrm_client


def test_osrm_matrix_parsing(monkeypatch, tmp_path):
    class Response:
        def raise_for_status(self):
            pass

        def json(self):
            return {"distances": [[0, 10], [10, 0]], "durations": [[0, 2], [2, 0]]}

    monkeypatch.setattr(osrm_client, "USE_OSRM", True)
    monkeypatch.setattr(osrm_client, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(osrm_client.requests, "get", lambda *args, **kwargs: Response())

    distances, durations = osrm_client.get_matrices([(23.7, 90.4), (23.8, 90.5)])

    assert np.array_equal(distances, np.array([[0, 10], [10, 0]]))
    assert np.array_equal(durations, np.array([[0, 2], [2, 0]]))
