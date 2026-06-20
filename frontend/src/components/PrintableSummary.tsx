import type { ComparisonResponse, Kpis, OptimizedRoute } from "@/lib/api";

interface Props {
  date: string;
  kpis: Kpis | undefined;
  comparison: ComparisonResponse | undefined;
  routes: OptimizedRoute[];
  hasRun: boolean;
}

/**
 * Print-only summary. Hidden on screen, visible only when window.print() runs.
 * Styling is intentionally minimal black-on-white for paper.
 */
export function PrintableSummary({ date, kpis, comparison, routes, hasRun }: Props) {
  const generatedAt = new Date().toLocaleString();
  return (
    <div id="print-summary" className="hidden print:block print:text-black">
      <header style={{ borderBottom: "2px solid #111", paddingBottom: 8, marginBottom: 16 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Dhaka Route Optimizer</h1>
        <div style={{ fontSize: 11, marginTop: 4 }}>
          Tejgaon Hub · Route summary for <strong>{date}</strong> · generated {generatedAt}
        </div>
      </header>

      {!hasRun && (
        <p style={{ fontSize: 12 }}>
          No optimization has been run for this date. Run "Optimize Today's Routes" before printing.
        </p>
      )}

      {hasRun && (
        <>
          <section style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 8px" }}>Key metrics</h2>
            <table style={tableStyle}>
              <tbody>
                <Row label="Distance saved today" value={comparison ? `${Math.round(comparison.naive.total_distance_km - comparison.optimized.total_distance_km)} km (${comparison.savings.distance_pct}%)` : "—"} />
                <Row label="Time saved today" value={comparison ? `${comparison.naive.total_duration_min - comparison.optimized.total_duration_min} min (${comparison.savings.duration_pct}%)` : "—"} />
                <Row label="Vehicles saved" value={comparison ? `${comparison.savings.vehicles_saved}` : "—"} />
                <Row label="Forecast error (MAPE)" value={kpis ? `${kpis.avg_forecast_mape.toFixed(1)}%` : "—"} />
              </tbody>
            </table>
          </section>

          <section style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 8px" }}>Naive vs optimized</h2>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={th}>Plan</th>
                  <th style={th}>Distance (km)</th>
                  <th style={th}>Duration (min)</th>
                  <th style={th}>Vehicles</th>
                </tr>
              </thead>
              <tbody>
                {comparison && (
                  <>
                    <tr>
                      <td style={td}>Naive baseline</td>
                      <td style={tdNum}>{Math.round(comparison.naive.total_distance_km)}</td>
                      <td style={tdNum}>{comparison.naive.total_duration_min}</td>
                      <td style={tdNum}>{comparison.naive.vehicles_used}</td>
                    </tr>
                    <tr>
                      <td style={td}>Optimized</td>
                      <td style={tdNum}>{Math.round(comparison.optimized.total_distance_km)}</td>
                      <td style={tdNum}>{comparison.optimized.total_duration_min}</td>
                      <td style={tdNum}>{comparison.optimized.vehicles_used}</td>
                    </tr>
                    <tr style={{ fontWeight: 700 }}>
                      <td style={td}>Savings</td>
                      <td style={tdNum}>{Math.round(comparison.naive.total_distance_km - comparison.optimized.total_distance_km)}</td>
                      <td style={tdNum}>{comparison.naive.total_duration_min - comparison.optimized.total_duration_min}</td>
                      <td style={tdNum}>{comparison.savings.vehicles_saved}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </section>

          <section>
            <h2 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 8px" }}>
              Optimized routes ({routes.length})
            </h2>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={th}>#</th>
                  <th style={th}>Vehicle</th>
                  <th style={th}>Stops</th>
                  <th style={th}>Distance (km)</th>
                  <th style={th}>Duration (min)</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((r, i) => (
                  <tr key={`${r.vehicle_id}-${i}`}>
                    <td style={tdNum}>{i + 1}</td>
                    <td style={td}>{r.vehicle_id}</td>
                    <td style={tdNum}>{r.stops_count}</td>
                    <td style={tdNum}>{r.distance_km}</td>
                    <td style={tdNum}>{r.duration_min}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      <footer style={{ marginTop: 24, fontSize: 10, color: "#444", borderTop: "1px solid #ccc", paddingTop: 6 }}>
        Dhaka Route Optimizer · printed from the Tejgaon Hub dispatcher console.
      </footer>
    </div>
  );
}

const tableStyle: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 11,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};
const th: React.CSSProperties = {
  textAlign: "left",
  borderBottom: "1px solid #111",
  padding: "4px 6px",
  fontWeight: 700,
};
const td: React.CSSProperties = {
  borderBottom: "1px solid #ddd",
  padding: "4px 6px",
};
const tdNum: React.CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };

function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td style={{ ...td, width: "55%" }}>{label}</td>
      <td style={tdNum}>{value}</td>
    </tr>
  );
}
