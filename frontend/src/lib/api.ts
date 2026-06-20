/**
 * Dhaka Route Optimizer — API client.
 * Backend contract: FastAPI service documented in the build brief, section 4.
 * Configure VITE_API_BASE_URL to point at the deployed backend.
 * When unset, the app falls back to mock fixtures so the UI works standalone.
 */
import { mockKpis, mockZones, mockForecast, mockComparison, mockOptimizedRoutes, mockSimulate } from "./mockData";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
export const MOCK_MODE = BASE.length === 0;

export type DemandLevel = "low" | "medium" | "high";

export interface Zone {
  h3_index: string;
  centroid_lat: number;
  centroid_lng: number;
  avg_daily_orders: number;
  order_count?: number;
  demand_level: DemandLevel;
}

export interface ForecastPoint {
  forecast_date: string;
  predicted_orders: number;
  model_used: string;
}

export interface RouteSummary {
  total_distance_km: number;
  total_duration_min: number;
  vehicles_used: number;
}

export interface ComparisonResponse {
  naive: RouteSummary;
  optimized: RouteSummary;
  savings: {
    distance_pct: number;
    duration_pct: number;
    vehicles_saved: number;
  };
}

export interface GeoJSONLineString {
  type: "LineString";
  coordinates: [number, number][]; // [lng, lat]
}

export interface OptimizedRoute {
  vehicle_id: string | number;
  stop_sequence: number | number[];
  route_geometry: GeoJSONLineString;
  distance_km: number;
  duration_min: number;
  stops_count: number;
}

export interface SimulateResponse {
  updated_routes: OptimizedRoute[];
  delta: {
    distance_km_change: number;
    duration_min_change: number;
  };
}

export interface Kpis {
  total_distance_saved_month_km: number;
  avg_vehicles_saved: number;
  avg_forecast_mape: number;
}

async function get<T>(path: string, mockValue: T): Promise<T> {
  if (MOCK_MODE) {
    await new Promise((r) => setTimeout(r, 180));
    return mockValue;
  }
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) {
    const err = new Error(`API ${path} failed: ${res.status}`);
    console.error(err);
    throw err;
  }
  return (await res.json()) as T;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const getZones = async () => {
  const zones = await get<Zone[]>("/zones", mockZones);
  return zones.map((z) => ({
    ...z,
    avg_daily_orders: z.avg_daily_orders ?? Math.round((z.order_count ?? 0) / 45),
  }));
};

export const getZoneForecast = (h3: string) =>
  get<ForecastPoint[] | { forecasts: ForecastPoint[] }>(`/zones/${h3}/forecast`, mockForecast(h3)).then((r) =>
    Array.isArray(r) ? r : r.forecasts,
  );

export const getRoutesComparison = (date: string) =>
  get<ComparisonResponse>(`/routes/comparison?date=${date}`, mockComparison);

export const getOptimizedRoutes = (date: string) =>
  get<OptimizedRoute[]>(`/routes/optimized?date=${date}`, mockOptimizedRoutes);

export const getKpis = async () => {
  const kpis = await get<
    Kpis | {
      distance_saved_km: number;
      vehicles_saved: number;
      avg_forecast_mape: number;
    }
  >("/kpis", mockKpis);
  if ("total_distance_saved_month_km" in kpis) return kpis;
  return {
    total_distance_saved_month_km: kpis.distance_saved_km,
    avg_vehicles_saved: kpis.vehicles_saved,
    avg_forecast_mape: kpis.avg_forecast_mape,
  };
};

export async function simulateOrder(body: {
  lat: number;
  lng: number;
  package_weight_kg: number;
}): Promise<SimulateResponse> {
  if (MOCK_MODE) {
    await new Promise((r) => setTimeout(r, 350));
    return mockSimulate(body);
  }
  const res = await fetch(`${BASE}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = new Error(`API /simulate failed: ${res.status}`);
    console.error(err);
    throw err;
  }
  return (await res.json()) as SimulateResponse;
}

export interface DispatchImport {
  id: string;
  filename: string;
  headers: string[];
  row_count: number;
  inferred_mapping: Record<string, string>;
  sample: Record<string, string>[];
}

export interface DispatchOrder {
  id: string;
  external_id: string;
  address: string;
  customer_name: string;
  phone: string;
  weight_kg: number;
  time_start: string;
  time_end: string;
  service_min: number;
  lat: number | null;
  lng: number | null;
  geocode_label: string;
  geocode_source: "tomtom" | "area_estimate" | "manual";
  needs_review: boolean;
}

export interface DispatchStop {
  id: string;
  order_id: string;
  address: string;
  customer_name: string;
  phone: string;
  lat: number;
  lng: number;
  eta: string;
  service_min: number;
}

export interface DispatchRoute {
  vehicle_id: number;
  driver_name: string;
  stops: DispatchStop[];
  stops_count: number;
  distance_km: number;
  drive_time_min: number;
  service_time_min: number;
  traffic_delay_min: number;
  capacity_utilization_pct: number;
  route_geometry: GeoJSONLineString;
}

export interface DispatchResult {
  id: string;
  departure_at: string;
  depot: { name: string; lat: number; lng: number };
  routing_source: string;
  traffic_available: boolean;
  routes: DispatchRoute[];
  totals: {
    orders: number;
    vehicles: number;
    distance_km: number;
    drive_time_min: number;
    traffic_delay_min: number;
  };
}

export interface DriverRouteResponse {
  departure_at: string;
  depot: { name: string; lat: number; lng: number };
  route: DispatchRoute;
  statuses: Record<string, { status: "delivered" | "failed"; at: string }>;
  expires_at: string;
}

export async function uploadOrders(file: File) {
  const body = new FormData();
  body.append("file", file);
  return api<DispatchImport>("/imports", { method: "POST", body });
}

export const mapOrderColumns = (id: string, mapping: Record<string, string>) =>
  api<DispatchOrder[]>(`/imports/${id}/mapping`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mapping, default_service_min: 5 }),
  });

export const correctDispatchOrder = (id: string, lat: number, lng: number, address?: string) =>
  api<DispatchOrder>(`/orders/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lat, lng, address }),
  });

export const createDispatchRun = (body: {
  import_id: string;
  departure_at: string;
  vehicle_count: number;
  capacity_stops: number;
  driver_names: string[];
}) => api<DispatchResult>("/dispatch-runs", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const publishDispatchRun = (id: string) =>
  api<{ driver_name: string; url: string; expires_at: string }[]>(`/dispatch-runs/${id}/publish`, { method: "POST" });

export const getDriverRoute = (token: string) =>
  api<DriverRouteResponse>(`/driver-routes/${encodeURIComponent(token)}`);

export const setDriverStopStatus = (token: string, stopId: string, status: "delivered" | "failed") =>
  api<{ status: string; at: string }>(`/driver-routes/${encodeURIComponent(token)}/stops/${stopId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
