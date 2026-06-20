import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ForecastPoint } from "@/lib/api";

export function ZoneForecastChart({ data }: { data: ForecastPoint[] }) {
  const chartData = data.map((p) => ({
    day: p.forecast_date.slice(5),
    orders: p.predicted_orders,
  }));
  return (
    <div>
      <div className="mb-1 text-[10px] uppercase tracking-wider text-mist">7-day forecast · orders/day</div>
      <div className="h-32 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="#2c3441" strokeDasharray="2 2" vertical={false} />
            <XAxis dataKey="day" tick={{ fill: "#A8B3C2", fontFamily: "IBM Plex Mono", fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "#A8B3C2", fontFamily: "IBM Plex Mono", fontSize: 10 }} axisLine={false} tickLine={false} width={32} />
            <Tooltip
              contentStyle={{ background: "#1F2630", border: "1px solid #2c3441", fontFamily: "IBM Plex Mono", fontSize: 11 }}
              labelStyle={{ color: "#A8B3C2" }}
              itemStyle={{ color: "#E8A33D" }}
              cursor={{ fill: "rgba(232,163,61,0.08)" }}
            />
            <Bar dataKey="orders" fill="#E8A33D" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
