import { useEffect, useRef } from "react";
import { MapContainer, TileLayer, Polygon, Polyline, Marker, useMap, useMapEvents } from "react-leaflet";
import { cellToBoundary } from "h3-js";
import L from "leaflet";
import type { OptimizedRoute, Zone } from "@/lib/api";
import { vehicleColor } from "@/lib/palette";

// Leaflet's default marker assets break under bundlers; point them at the CDN copies.
const markerIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

interface Props {
  zones: Zone[];
  routes: OptimizedRoute[];
  highlightedZone: string | null;
  simPin: { lat: number; lng: number } | null;
  onMapClick: (lat: number, lng: number) => void;
}

const DHAKA_CENTER: [number, number] = [23.78, 90.4];

// NOTE: OpenStreetMap raster tiles — free, no API key. Drop-in upgrade path:
// swap TileLayer for a Mapbox GL or MapTiler vector layer for richer styling.
export function MapView({ zones, routes, highlightedZone, simPin, onMapClick }: Props) {
  return (
    <MapContainer
      center={DHAKA_CENTER}
      zoom={12}
      className="h-full w-full"
      zoomControl
      attributionControl
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickHandler onMapClick={onMapClick} />
      <HexLayer zones={zones} highlightedZone={highlightedZone} />
      <RouteLayer routes={routes} />
      {simPin && <Marker position={[simPin.lat, simPin.lng]} icon={markerIcon} />}
    </MapContainer>
  );
}

function ClickHandler({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function HexLayer({ zones, highlightedZone }: { zones: Zone[]; highlightedZone: string | null }) {
  const map = useMap();
  const highlightRef = useRef<string | null>(null);

  useEffect(() => {
    if (highlightedZone && highlightedZone !== highlightRef.current) {
      const z = zones.find((zz) => zz.h3_index === highlightedZone);
      if (z) map.flyTo([z.centroid_lat, z.centroid_lng], 13, { duration: 0.8 });
      highlightRef.current = highlightedZone;
    }
  }, [highlightedZone, zones, map]);

  return (
    <>
      {zones.map((z) => {
        const ring = cellToBoundary(z.h3_index) as [number, number][]; // [lat, lng]
        const fill =
          z.demand_level === "high"
            ? "#E8A33D"
            : z.demand_level === "medium"
              ? "#E8A33D"
              : "#A8B3C2";
        const fillOpacity = z.demand_level === "high" ? 0.45 : z.demand_level === "medium" ? 0.25 : 0.12;
        const isHi = z.demand_level === "high";
        const isHighlighted = highlightedZone === z.h3_index;
        return (
          <Polygon
            key={z.h3_index}
            positions={ring}
            pathOptions={{
              color: isHighlighted ? "#E8A33D" : "#2c3441",
              weight: isHighlighted ? 3 : 1,
              fillColor: fill,
              fillOpacity,
              className: isHi ? "hex-pulse" : undefined,
            }}
          />
        );
      })}
    </>
  );
}

function RouteLayer({ routes }: { routes: OptimizedRoute[] }) {
  return (
    <>
      {routes.map((r, i) => {
        const positions = r.route_geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
        return (
          <Polyline
            key={`${r.vehicle_id}-${i}`}
            positions={positions}
            pathOptions={{
              color: vehicleColor(i),
              weight: 4,
              opacity: 0.92,
              className: "route-flow",
            }}
          />
        );
      })}
    </>
  );
}
