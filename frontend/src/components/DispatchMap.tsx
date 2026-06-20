import { useEffect, useState, type ComponentType } from "react";
import type { DispatchOrder, DispatchRoute } from "@/lib/api";

export interface DispatchMapProps {
  orders: DispatchOrder[];
  routes: DispatchRoute[];
  selectedOrderId: string | null;
  onMapClick?: (lat: number, lng: number) => void;
}

export function DispatchMap(props: DispatchMapProps) {
  const [Map, setMap] = useState<ComponentType<DispatchMapProps> | null>(null);

  useEffect(() => {
    void import("./DispatchMapClient").then((module) => setMap(() => module.DispatchMapClient));
  }, []);

  return Map ? <Map {...props} /> : <div className="h-full w-full animate-pulse bg-[#1b232d]" />;
}
