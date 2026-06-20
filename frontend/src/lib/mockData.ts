/**
 * Mock fixtures matching the FastAPI backend contracts (build brief §4).
 * Used when VITE_API_BASE_URL is unset so the UI works standalone.
 */
import { latLngToCell, cellToLatLng } from "h3-js";
import type {
  ComparisonResponse,
  ForecastPoint,
  Kpis,
  OptimizedRoute,
  SimulateResponse,
  Zone,
} from "./api";

const DHAKA_CENTERS: Array<[number, number, "low" | "medium" | "high", string]> = [
  [23.7806, 90.4071, "high", "Tejgaon"],
  [23.7509, 90.3934, "high", "Dhanmondi"],
  [23.7461, 90.3742, "medium", "Mohammadpur"],
  [23.8103, 90.4125, "high", "Gulshan"],
  [23.7925, 90.4078, "medium", "Banani"],
  [23.7644, 90.3589, "low", "Mirpur South"],
  [23.8223, 90.3654, "medium", "Mirpur"],
  [23.7270, 90.4106, "medium", "Motijheel"],
  [23.7104, 90.4074, "low", "Old Dhaka"],
  [23.7689, 90.4254, "low", "Badda"],
  [23.7989, 90.4501, "medium", "Bashundhara"],
  [23.7340, 90.3920, "low", "Hazaribagh"],
];

const H3_RES = 8;

export const mockZones: Zone[] = DHAKA_CENTERS.map(([lat, lng, level, _name]) => {
  const h3_index = latLngToCell(lat, lng, H3_RES);
  const [clat, clng] = cellToLatLng(h3_index);
  const base = level === "high" ? 140 : level === "medium" ? 70 : 28;
  return {
    h3_index,
    centroid_lat: clat,
    centroid_lng: clng,
    avg_daily_orders: base + Math.floor(Math.random() * 25),
    demand_level: level,
  };
});

// Friendly name lookup keyed by h3_index for UI labels.
export const ZONE_NAMES: Record<string, string> = Object.fromEntries(
  mockZones.map((z, i) => [z.h3_index, DHAKA_CENTERS[i][3]]),
);

export function mockForecast(h3: string): ForecastPoint[] {
  const zone = mockZones.find((z) => z.h3_index === h3);
  const base = zone?.avg_daily_orders ?? 40;
  const today = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i + 1);
    const noise = Math.sin(i * 1.3) * 0.18 + (Math.random() - 0.5) * 0.12;
    return {
      forecast_date: d.toISOString().slice(0, 10),
      predicted_orders: Math.max(1, Math.round(base * (1 + noise))),
      model_used: "prophet",
    };
  });
}

export const mockComparison: ComparisonResponse = {
  naive: { total_distance_km: 412.6, total_duration_min: 938, vehicles_used: 9 },
  optimized: { total_distance_km: 268.4, total_duration_min: 612, vehicles_used: 6 },
  savings: { distance_pct: 35, duration_pct: 34, vehicles_saved: 3 },
};

// Build realistic-looking polylines by stitching zone centroids per vehicle.
const HUB: [number, number] = [23.7806, 90.4071]; // Tejgaon Hub

function makeRoute(vehicleId: string, zoneIdx: number[], idx: number): OptimizedRoute {
  const coords: [number, number][] = [HUB];
  zoneIdx.forEach((i) => {
    const z = mockZones[i];
    // small jitter to avoid straight lines
    coords.push([z.centroid_lng + (Math.random() - 0.5) * 0.004, z.centroid_lat + (Math.random() - 0.5) * 0.004]);
  });
  coords.push([HUB[1], HUB[0]]);
  // Convert HUB lat,lng to lng,lat for first/last entries
  coords[0] = [HUB[1], HUB[0]];

  const distance = 18 + idx * 6 + Math.random() * 8;
  const duration = distance * 2.3;
  return {
    vehicle_id: vehicleId,
    stop_sequence: zoneIdx.length,
    route_geometry: { type: "LineString", coordinates: coords },
    distance_km: Math.round(distance * 10) / 10,
    duration_min: Math.round(duration),
    stops_count: zoneIdx.length,
  };
}

export const mockOptimizedRoutes: OptimizedRoute[] = [
  makeRoute("V-01", [3, 4, 10], 0),
  makeRoute("V-02", [1, 2, 11], 1),
  makeRoute("V-03", [7, 8, 9], 2),
  makeRoute("V-04", [5, 6], 3),
  makeRoute("V-05", [0, 4], 4),
  makeRoute("V-06", [2, 5, 6], 5),
];

export const mockKpis: Kpis = {
  total_distance_saved_month_km: 3142,
  avg_vehicles_saved: 2.8,
  avg_forecast_mape: 11.4,
};

export function mockSimulate(body: { lat: number; lng: number; package_weight_kg: number }): SimulateResponse {
  // Insert the new stop into the nearest vehicle's route and report a small delta.
  const updated = mockOptimizedRoutes.map((r) => ({
    ...r,
    route_geometry: { ...r.route_geometry, coordinates: r.route_geometry.coordinates.map((c) => [...c] as [number, number]) },
  }));
  let bestIdx = 0;
  let bestDist = Infinity;
  updated.forEach((r, i) => {
    r.route_geometry.coordinates.forEach(([lng, lat]) => {
      const d = (lat - body.lat) ** 2 + (lng - body.lng) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
  });
  const target = updated[bestIdx];
  // insert before last (return to hub)
  target.route_geometry.coordinates.splice(target.route_geometry.coordinates.length - 1, 0, [body.lng, body.lat]);
  const extraKm = 1.2 + body.package_weight_kg * 0.05 + Math.random() * 0.6;
  target.distance_km = Math.round((target.distance_km + extraKm) * 10) / 10;
  target.duration_min = Math.round(target.duration_min + extraKm * 2.3 + 4);
  target.stops_count += 1;
  return {
    updated_routes: updated,
    delta: {
      distance_km_change: Math.round(extraKm * 10) / 10,
      duration_min_change: Math.round(extraKm * 2.3 + 4),
    },
  };
}
