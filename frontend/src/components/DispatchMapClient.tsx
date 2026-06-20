import { CircleMarker, MapContainer, Popup, Polyline, TileLayer, useMapEvents } from "react-leaflet";
import type { DispatchMapProps } from "./DispatchMap";
import { vehicleColor } from "@/lib/palette";

const CENTER: [number, number] = [23.78, 90.4];

export function DispatchMapClient({ orders, routes, selectedOrderId, onMapClick }: DispatchMapProps) {
  return (
    <MapContainer center={CENTER} zoom={12} className="h-full w-full" zoomControl attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {onMapClick && <MapClick onClick={onMapClick} />}
      <CircleMarker center={[23.7644, 90.3938]} radius={9} pathOptions={{ color: "#111827", fillColor: "#f2ad3d", fillOpacity: 1, weight: 3 }}>
        <Popup>Tejgaon Hub</Popup>
      </CircleMarker>
      {orders.filter((order) => order.lat !== null && order.lng !== null).map((order) => (
        <CircleMarker
          key={order.id}
          center={[order.lat!, order.lng!]}
          radius={selectedOrderId === order.id ? 9 : 5}
          pathOptions={{
            color: selectedOrderId === order.id ? "#ffffff" : order.needs_review ? "#e0654f" : "#18202b",
            fillColor: order.needs_review ? "#e0654f" : "#3fae9b",
            fillOpacity: 0.95,
            weight: selectedOrderId === order.id ? 3 : 1,
          }}
        >
          <Popup><strong>{order.external_id}</strong><br />{order.address}</Popup>
        </CircleMarker>
      ))}
      {routes.map((route, index) => (
        <Polyline
          key={route.vehicle_id}
          positions={route.route_geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number])}
          pathOptions={{ color: vehicleColor(index), weight: 5, opacity: 0.9, className: "route-flow" }}
        />
      ))}
    </MapContainer>
  );
}

function MapClick({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (event) => onClick(event.latlng.lat, event.latlng.lng) });
  return null;
}
