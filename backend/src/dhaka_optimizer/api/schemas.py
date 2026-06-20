from pydantic import BaseModel, Field


class Zone(BaseModel):
    h3_index: str
    centroid_lat: float
    centroid_lng: float
    order_count: int
    demand_level: str


class SimulateOrder(BaseModel):
    lat: float = Field(ge=23.65, le=23.95)
    lng: float = Field(ge=90.25, le=90.55)
    package_weight_kg: float = Field(gt=0, le=20)


class Summary(BaseModel):
    total_distance_km: float
    total_duration_min: float
    vehicles_used: int


class Savings(BaseModel):
    distance_pct: float
    duration_pct: float
    vehicles_saved: int


class Comparison(BaseModel):
    date: str
    naive: Summary
    optimized: Summary
    savings: Savings
    routes: list[dict]


class ImportMapping(BaseModel):
    mapping: dict[str, str]
    default_service_min: int = Field(default=5, ge=1, le=120)


class OrderCorrection(BaseModel):
    lat: float = Field(ge=23.65, le=23.95)
    lng: float = Field(ge=90.25, le=90.55)
    address: str | None = Field(default=None, max_length=500)


class DispatchRun(BaseModel):
    import_id: str
    departure_at: str
    vehicle_count: int = Field(ge=1, le=10)
    capacity_stops: int = Field(ge=1, le=100)
    driver_names: list[str] = Field(default_factory=list, max_length=10)


class StopStatus(BaseModel):
    status: str
