import { Bar, BarChart, Cell, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { ComparisonResponse } from "@/lib/api";

interface Props {
  comparison: ComparisonResponse | undefined;
  hasRun: boolean;
}

export function ComparisonPanel({ comparison, hasRun }: Props) {
  if (!hasRun || !comparison) {
    return (
      <div className="rounded-md border border-dashed border-border bg-panel p-4 text-sm text-mist">
        No optimization run yet for this date. Hit{" "}
        <span className="font-semibold text-amber">Optimize Today's Routes</span> to generate one.
      </div>
    );
  }

  const distanceData = [
    { plan: "Naive", value: comparison.naive.total_distance_km, fill: "#E0654F" },
    { plan: "Optimized", value: comparison.optimized.total_distance_km, fill: "#3FAE9B" },
  ];
  const durationData = [
    { plan: "Naive", value: comparison.naive.total_duration_min, fill: "#E0654F" },
    { plan: "Optimized", value: comparison.optimized.total_duration_min, fill: "#3FAE9B" },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-panel p-3">
        <header className="mb-2 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold">Distance · km</h3>
          <Legend />
        </header>
        <CompareBars data={distanceData} unit="km" />
      </div>
      <div className="rounded-md border border-border bg-panel p-3">
        <header className="mb-2 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold">Duration · min</h3>
          <Legend />
        </header>
        <CompareBars data={durationData} unit="min" />
      </div>
      <div className="rounded-md border border-border bg-panel p-3">
        <h3 className="mb-2 text-sm font-semibold">Fleet used</h3>
        <div className="flex items-end justify-around gap-4">
          <FleetStat label="Naive" value={comparison.naive.vehicles_used} colorClass="text-coral" />
          <FleetStat label="Optimized" value={comparison.optimized.vehicles_used} colorClass="text-teal" />
          <FleetStat label="Saved" value={comparison.savings.vehicles_saved} colorClass="text-teal" plus />
        </div>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-mist">
      <span className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-sm bg-coral" /> Naive
      </span>
      <span className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-sm bg-teal" /> Optimized
      </span>
    </div>
  );
}

function CompareBars({ data, unit }: { data: Array<{ plan: string; value: number; fill: string }>; unit: string }) {
  return (
    <div className="h-28 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 44, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#2c3441" strokeDasharray="2 2" horizontal={false} />
          <XAxis type="number" tick={{ fill: "#A8B3C2", fontFamily: "IBM Plex Mono", fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="plan"
            tick={{ fill: "#A8B3C2", fontFamily: "IBM Plex Mono", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={72}
          />
          <Bar dataKey="value" radius={[0, 3, 3, 0]} isAnimationActive={false}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.fill} />
            ))}
            <LabelList
              dataKey="value"
              position="right"
              formatter={(v) => `${Math.round(Number(v))} ${unit}`}
              style={{ fill: "#e6ebf2", fontFamily: "IBM Plex Mono", fontSize: 11 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function FleetStat({ label, value, colorClass, plus }: { label: string; value: number; colorClass: string; plus?: boolean }) {
  return (
    <div className="text-center">
      <div className={`font-mono text-3xl font-semibold tabular-nums ${colorClass}`}>
        {plus && value > 0 ? "−" : ""}
        {value}
      </div>
      <div className="mt-1 text-[10px] uppercase tracking-wider text-mist">{label}</div>
    </div>
  );
}
