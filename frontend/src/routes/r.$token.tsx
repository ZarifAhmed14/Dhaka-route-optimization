import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleX, Clock3, MapPin, Navigation, PackageCheck, Phone } from "lucide-react";
import { getDriverRoute, setDriverStopStatus } from "@/lib/api";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/r/$token")({
  head: () => ({ meta: [{ title: "Driver Route · Routewise Dhaka" }, { name: "referrer", content: "no-referrer" }] }),
  component: DriverRoutePage,
});

function DriverRoutePage() {
  const { token } = Route.useParams();
  const queryClient = useQueryClient();
  const routeQuery = useQuery({ queryKey: ["driver-route", token], queryFn: () => getDriverRoute(token) });
  const status = useMutation({
    mutationFn: ({ stopId, value }: { stopId: string; value: "delivered" | "failed" }) => setDriverStopStatus(token, stopId, value),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["driver-route", token] }),
  });

  if (routeQuery.isLoading) return <StateScreen>Loading route...</StateScreen>;
  if (routeQuery.isError || !routeQuery.data) return <StateScreen>This route link is invalid or expired.</StateScreen>;

  const data = routeQuery.data;
  const completed = Object.values(data.statuses).filter((entry) => entry.status === "delivered").length;
  return (
    <div className="min-h-dvh bg-[#11161d] text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-[#171e27]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <div><div className="font-display font-bold">{data.route.driver_name}</div><div className="font-mono text-[10px] uppercase text-mist">Routewise Dhaka</div></div>
          <div className="text-right"><div className="font-mono text-sm text-teal">{completed}/{data.route.stops_count}</div><div className="text-[10px] uppercase text-mist">delivered</div></div>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 py-5">
        <div className="grid grid-cols-3 border border-border bg-panel text-center">
          <Metric value={`${data.route.stops_count}`} label="stops" />
          <Metric value={`${data.route.distance_km}`} label="km" />
          <Metric value={`${data.route.drive_time_min + data.route.service_time_min}`} label="minutes" />
        </div>
        <div className="mt-4 flex items-center gap-2 border-l-2 border-amber bg-panel px-3 py-2 text-xs text-mist"><Clock3 className="h-4 w-4 text-amber" />Depart {new Date(data.departure_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</div>

        <ol className="mt-5 space-y-3">
          {data.route.stops.map((stop, index) => {
            const saved = data.statuses[stop.id];
            return (
              <li key={stop.id} className={`border p-4 ${saved ? "border-teal/40 bg-teal/5" : "border-border bg-panel"}`}>
                <div className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-amber font-mono text-xs font-bold text-ink">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{stop.customer_name || stop.order_id}</div>
                    <div className="mt-1 text-sm text-mist">{stop.address}</div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-mist">
                      <span>{new Date(stop.eta).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ETA</span>
                      <span>{stop.service_min} min stop</span>
                    </div>
                  </div>
                  {saved?.status === "delivered" && <Check className="h-5 w-5 text-teal" />}
                  {saved?.status === "failed" && <CircleX className="h-5 w-5 text-coral" />}
                </div>
                {!saved && (
                  <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-2">
                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=driving`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 bg-amber px-3 text-sm font-semibold text-ink"><Navigation className="h-4 w-4" /> Navigate</a>
                    {stop.phone && <a href={`tel:${stop.phone.replace(/[^+\d]/g, "")}`} aria-label="Call customer" className="inline-flex h-10 w-10 items-center justify-center border border-border bg-secondary"><Phone className="h-4 w-4" /></a>}
                    <Button variant="outline" size="icon" title="Mark failed" onClick={() => status.mutate({ stopId: stop.id, value: "failed" })}><CircleX className="h-4 w-4" /></Button>
                    <Button className="col-span-3" onClick={() => status.mutate({ stopId: stop.id, value: "delivered" })}><PackageCheck className="h-4 w-4" /> Mark delivered</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}

function StateScreen({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center bg-[#11161d] px-6 text-center text-mist"><MapPin className="mr-3 h-5 w-5 text-amber" />{children}</div>;
}

function Metric({ value, label }: { value: string; label: string }) {
  return <div className="border-r border-border p-3 last:border-r-0"><div className="font-mono text-lg">{value}</div><div className="text-[10px] uppercase text-mist">{label}</div></div>;
}
