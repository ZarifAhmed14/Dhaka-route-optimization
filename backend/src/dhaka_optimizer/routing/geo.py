from math import atan2, cos, radians, sin, sqrt

EARTH_KM = 6371.0


def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1 = map(radians, a)
    lat2, lng2 = map(radians, b)
    dlat, dlng = lat2 - lat1, lng2 - lng1
    h = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlng / 2) ** 2
    return 2 * EARTH_KM * atan2(sqrt(h), sqrt(1 - h))


def angle_from(origin: tuple[float, float], point: tuple[float, float]) -> float:
    return atan2(point[0] - origin[0], point[1] - origin[1])
