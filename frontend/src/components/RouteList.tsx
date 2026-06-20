import { Truck } from "lucide-react";
import type { OptimizedRoute } from "@/lib/api";
import { vehicleColor } from "@/lib/palette";

interface Props {
  routes: OptimizedRoute[] | undefined;
  hasRun: boolean;
}

export function RouteList({ routes, hasRun }: Props) {
  if (!hasRun) {
    return (
      <p className="text-sm text-mist">
        No optimization run yet for this date. Hit Optimize Today's Routes to generate one.
      </p>
    );
  }
  if (!routes || routes.length === 0) {
    return <p className="text-sm text-mist">No routes returned.</p>;
  }
  return (
    <ul className="divide-y divide-border rounded-md border border-border bg-panel">
      {routes.map((r, i) => (
        <li key={`${r.vehicle_id}-${i}`} className="flex items-center gap-3 px-3 py-2.5">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm"
            style={{ background: vehicleColor(i), color: "#161b22" }}
            aria-hidden
          >
            <Truck className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-sm">{r.vehicle_id}</div>
            <div className="font-mono text-[11px] text-mist">
              {r.stops_count} stops · {r.distance_km} km · {r.duration_min} min
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
