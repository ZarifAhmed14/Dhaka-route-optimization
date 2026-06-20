import type { Kpis, ComparisonResponse } from "@/lib/api";

interface Props {
  kpis: Kpis | undefined;
  comparison: ComparisonResponse | undefined;
}

export function KpiCardRow({ kpis, comparison }: Props) {
  const distancePct = comparison?.savings.distance_pct;
  const distanceKm =
    comparison ? Math.round(comparison.naive.total_distance_km - comparison.optimized.total_distance_km) : null;
  const durationPct = comparison?.savings.duration_pct;
  const durationMin =
    comparison ? comparison.naive.total_duration_min - comparison.optimized.total_duration_min : null;
  const vehiclesSaved = comparison?.savings.vehicles_saved;
  const mape = kpis?.avg_forecast_mape;

  return (
    <div className="grid grid-cols-2 gap-3">
      <Card
        label="Distance saved today"
        value={distanceKm !== null ? `${distanceKm}` : "—"}
        unit="km"
        sub={distancePct !== undefined ? `${distancePct}% less driving` : "Run optimize to see savings"}
        positive={distanceKm !== null && distanceKm > 0}
      />
      <Card
        label="Time saved today"
        value={durationMin !== null ? `${durationMin}` : "—"}
        unit="min"
        sub={durationPct !== undefined ? `${durationPct}% faster` : "Run optimize to see savings"}
        positive={durationMin !== null && durationMin > 0}
      />
      <Card
        label="Vehicles saved"
        value={vehiclesSaved !== undefined ? `${vehiclesSaved}` : "—"}
        unit="fleet"
        sub={kpis ? `${kpis.avg_vehicles_saved.toFixed(1)} avg / day` : ""}
        positive={vehiclesSaved !== undefined && vehiclesSaved > 0}
      />
      <Card
        label="Forecast error"
        value={mape !== undefined ? `${mape.toFixed(1)}` : "—"}
        unit="% MAPE"
        sub="Lower is better"
        positive={false}
        neutral
      />
    </div>
  );
}

function Card({
  label,
  value,
  unit,
  sub,
  positive,
  neutral,
}: {
  label: string;
  value: string;
  unit: string;
  sub: string;
  positive: boolean;
  neutral?: boolean;
}) {
  const numColor = neutral ? "text-mist" : positive ? "text-teal" : "text-mist";
  return (
    <div className="rounded-md border border-border bg-panel p-3">
      <div className="text-[11px] uppercase tracking-wider text-mist">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className={`font-mono text-2xl font-semibold tabular-nums ${numColor}`}>{value}</span>
        <span className="font-mono text-[11px] text-mist">{unit}</span>
      </div>
      {sub && <div className="mt-1 text-[11px] text-mist">{sub}</div>}
    </div>
  );
}
