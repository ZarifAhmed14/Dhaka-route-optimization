import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getZoneForecast, type Zone } from "@/lib/api";
import { ZONE_NAMES } from "@/lib/mockData";
import { ZoneForecastChart } from "./ZoneForecastChart";

interface Props {
  zones: Zone[] | undefined;
  isLoading: boolean;
  onZoneHover: (h3: string | null) => void;
}

const demandRank: Record<string, number> = { high: 0, medium: 1, low: 2 };

export function ZonePanel({ zones, isLoading, onZoneHover }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);

  if (isLoading) {
    return <p className="text-sm text-mist">Loading zones...</p>;
  }
  if (!zones || zones.length === 0) {
    return <p className="text-sm text-mist">No zones available yet.</p>;
  }

  const sorted = [...zones].sort(
    (a, b) => demandRank[a.demand_level] - demandRank[b.demand_level] || b.avg_daily_orders - a.avg_daily_orders,
  );

  return (
    <ul className="divide-y divide-border rounded-md border border-border bg-panel">
      {sorted.map((z) => {
        const open = expanded === z.h3_index;
        const name = ZONE_NAMES[z.h3_index] ?? `Zone ${z.h3_index.slice(-6)}`;
        return (
          <li key={z.h3_index}>
            <button
              type="button"
              onClick={() => {
                setExpanded(open ? null : z.h3_index);
                onZoneHover(open ? null : z.h3_index);
              }}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-secondary/40"
            >
              {open ? <ChevronDown className="h-4 w-4 text-mist" /> : <ChevronRight className="h-4 w-4 text-mist" />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{name}</div>
                <div className="font-mono text-[11px] text-mist">
                  {z.avg_daily_orders} orders/day
                </div>
              </div>
              <DemandPill level={z.demand_level} />
            </button>
            {open && <ZoneForecastSection h3={z.h3_index} />}
          </li>
        );
      })}
    </ul>
  );
}

function DemandPill({ level }: { level: "low" | "medium" | "high" }) {
  const styles =
    level === "high"
      ? "bg-amber/20 text-amber border-amber/40"
      : level === "medium"
        ? "bg-amber/10 text-amber border-amber/30"
        : "bg-secondary text-mist border-border";
  return (
    <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${styles}`}>
      {level}
    </span>
  );
}

function ZoneForecastSection({ h3 }: { h3: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["forecast", h3],
    queryFn: () => getZoneForecast(h3),
  });

  if (isLoading) return <div className="px-3 pb-3 text-xs text-mist">Loading forecast...</div>;
  if (isError) return <div className="px-3 pb-3 text-xs text-mist">Not enough order history yet to forecast this zone.</div>;
  if (!data || data.length === 0)
    return <div className="px-3 pb-3 text-xs text-mist">Not enough order history yet to forecast this zone.</div>;
  return (
    <div className="px-3 pb-3">
      <ZoneForecastChart data={data} />
    </div>
  );
}
