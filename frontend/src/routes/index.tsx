import { createFileRoute } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check, ChevronRight, CircleAlert, Navigation, PackageCheck, Send, Upload,
} from "lucide-react";
import {
  correctDispatchOrder, createDispatchRun, mapOrderColumns, publishDispatchRun, uploadOrders,
  type DispatchImport, type DispatchOrder, type DispatchResult,
} from "@/lib/api";
import { DispatchMap } from "@/components/DispatchMap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Routewise Dhaka · Dispatch Desk" },
      { name: "description", content: "Traffic-aware route planning for Dhaka delivery teams." },
    ],
  }),
  component: DispatchDesk,
});

const fields = [
  ["order_id", "Order ID", true], ["address", "Delivery address", true],
  ["customer_name", "Customer name", false], ["phone", "Phone", false],
  ["weight_kg", "Weight (kg)", false], ["time_start", "Window start", false],
  ["time_end", "Window end", false], ["service_min", "Service minutes", false],
] as const;

const steps = ["Import", "Columns", "Addresses", "Fleet", "Dispatch"] as const;

function localDateTime(hoursAhead = 2) {
  const date = new Date(Date.now() + hoursAhead * 3600000);
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function hasConfidentRequiredMapping(data: DispatchImport) {
  const orderId = data.inferred_mapping.order_id;
  const address = data.inferred_mapping.address;
  return Boolean(orderId && address && orderId !== address && data.headers.includes(orderId) && data.headers.includes(address));
}

function DispatchDesk() {
  const [uploaded, setUploaded] = useState<DispatchImport | null>(null);
  const [autoMapping, setAutoMapping] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [orders, setOrders] = useState<DispatchOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [departure, setDeparture] = useState(localDateTime());
  const [vehicles, setVehicles] = useState(6);
  const [capacity, setCapacity] = useState(25);
  const [drivers, setDrivers] = useState<string[]>(Array.from({ length: 6 }, (_, i) => `Driver ${i + 1}`));
  const [result, setResult] = useState<DispatchResult | null>(null);
  const [links, setLinks] = useState<{ driver_name: string; url: string; expires_at: string }[]>([]);

  const upload = useMutation({
    mutationFn: uploadOrders,
    onSuccess: async (data) => {
      setUploaded(data);
      setMapping(data.inferred_mapping);
      setOrders([]);
      setResult(null);
      if (!hasConfidentRequiredMapping(data)) {
        toast.message("Review the required column matches");
        return;
      }
      setAutoMapping(true);
      try {
        const mappedOrders = await mapOrderColumns(data.id, data.inferred_mapping);
        setOrders(mappedOrders);
        toast.success(`${data.row_count} orders imported · columns matched automatically`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not process the mapped columns");
      } finally {
        setAutoMapping(false);
      }
    },
    onError: (error) => toast.error(error.message),
  });
  const applyMap = useMutation({
    mutationFn: () => mapOrderColumns(uploaded!.id, mapping),
    onSuccess: (data) => {
      setOrders(data);
      toast.success("Addresses processed");
    },
    onError: (error) => toast.error(error.message),
  });
  const run = useMutation({
    mutationFn: () => createDispatchRun({
      import_id: uploaded!.id,
      departure_at: new Date(departure).toISOString(),
      vehicle_count: vehicles,
      capacity_stops: capacity,
      driver_names: drivers.slice(0, vehicles),
    }),
    onSuccess: (data) => {
      setResult(data);
      setLinks([]);
      toast.success(`${data.totals.orders} orders assigned across ${data.totals.vehicles} routes`);
    },
    onError: (error) => toast.error(error.message),
  });
  const publish = useMutation({
    mutationFn: () => publishDispatchRun(result!.id),
    onSuccess: (data) => {
      const localLinks = data.map((link) => ({ ...link, url: `${window.location.origin}/r/${link.url.split("/").pop()}` }));
      setLinks(localLinks);
      toast.success("Driver links are ready");
    },
    onError: (error) => toast.error(error.message),
  });

  const unresolved = orders.filter((order) => order.needs_review || order.lat === null || order.lng === null);
  const stage = result ? 4 : orders.length ? (unresolved.length ? 2 : 3) : autoMapping ? 2 : uploaded ? 1 : 0;
  const selected = orders.find((order) => order.id === selectedOrder) ?? null;

  const correctAt = async (lat: number, lng: number) => {
    if (!selected) return;
    try {
      const updated = await correctDispatchOrder(selected.id, lat, lng);
      setOrders((current) => current.map((order) => order.id === updated.id ? updated : order));
      setSelectedOrder(null);
      toast.success(`${updated.external_id} pinned`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update address");
    }
  };

  const acceptEstimates = async () => {
    const estimated = unresolved.filter((order) => order.lat !== null && order.lng !== null);
    try {
      const updated = await Promise.all(estimated.map((order) => correctDispatchOrder(order.id, order.lat!, order.lng!)));
      const byId = new Map(updated.map((order) => [order.id, order]));
      setOrders((current) => current.map((order) => byId.get(order.id) ?? order));
      toast.success(`${updated.length} area estimates accepted`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not accept estimates");
    }
  };

  return (
    <div className="min-h-dvh bg-[#11161d] text-foreground">
      <header className="border-b border-border bg-[#171e27] px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold tracking-normal">Routewise Dhaka</h1>
            <p className="font-mono text-[11px] uppercase text-mist">Tejgaon dispatch desk · Bangladesh pilot</p>
          </div>
          <ol data-testid="workflow-stepper" aria-label="Dispatch workflow" className="hidden min-w-[560px] max-w-2xl flex-1 items-center md:flex">
            {steps.map((label, index) => {
              const state = index < stage ? "complete" : index === stage ? "current" : "future";
              return (
                <li
                  key={label}
                  data-step-state={state}
                  aria-current={state === "current" ? "step" : undefined}
                  className={`flex items-center ${index < steps.length - 1 ? "flex-1" : ""}`}
                >
                  <span className="flex shrink-0 items-center gap-2">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full border font-mono text-[11px] font-semibold ${state === "complete" ? "border-teal bg-teal text-ink" : state === "current" ? "border-amber bg-amber text-ink" : "border-[#465263] text-mist"}`}>
                      {state === "complete" ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
                    </span>
                    <span className={`text-xs font-medium ${state === "future" ? "text-mist" : "text-foreground"}`}>{label}</span>
                    {state === "complete" && <span className="sr-only">completed</span>}
                  </span>
                  {index < steps.length - 1 && <span aria-hidden="true" className={`mx-3 h-px min-w-5 flex-1 ${index < stage ? "bg-teal" : "bg-[#394453]"}`} />}
                </li>
              );
            })}
          </ol>
          <div data-testid="mobile-step-summary" className="font-mono text-[11px] uppercase text-mist md:hidden">
            Step {stage + 1} of {steps.length} · <span className="text-amber">{steps[stage]}</span>
          </div>
        </div>
      </header>

      <main className="grid min-h-[calc(100dvh-73px)] lg:grid-cols-[minmax(420px,0.85fr)_minmax(520px,1.35fr)]">
        <section className="overflow-y-auto border-r border-border bg-[#151b23] p-4 lg:max-h-[calc(100dvh-73px)] lg:p-5">
          {!uploaded && <UploadStep pending={upload.isPending} onFile={(file) => upload.mutate(file)} />}

          {uploaded && orders.length === 0 && autoMapping && <AddressProcessingStep rowCount={uploaded.row_count} />}

          {uploaded && orders.length === 0 && !autoMapping && (
            <MappingStep
              uploaded={uploaded}
              mapping={mapping}
              onChange={(field, value) => setMapping((current) => ({ ...current, [field]: value }))}
              onBack={() => { setUploaded(null); setAutoMapping(false); }}
              onContinue={() => applyMap.mutate()}
              pending={applyMap.isPending}
            />
          )}

          {orders.length > 0 && !result && unresolved.length > 0 && (
            <ReviewStep
              orders={orders}
              unresolved={unresolved}
              selectedId={selectedOrder}
              onSelect={setSelectedOrder}
              onBack={() => setOrders([])}
              onAcceptEstimates={acceptEstimates}
            />
          )}

          {orders.length > 0 && !result && unresolved.length === 0 && (
            <FleetStep
              orderCount={orders.length}
              departure={departure}
              vehicles={vehicles}
              capacity={capacity}
              drivers={drivers}
              pending={run.isPending}
              onDeparture={setDeparture}
              onVehicles={(count) => {
                setVehicles(count);
                setDrivers((current) => Array.from({ length: count }, (_, i) => current[i] ?? `Driver ${i + 1}`));
              }}
              onCapacity={setCapacity}
              onDriver={(index, name) => setDrivers((current) => current.map((value, i) => i === index ? name : value))}
              onBack={() => setOrders([])}
              onRun={() => run.mutate()}
            />
          )}

          {result && (
            <DispatchSummary
              result={result}
              links={links}
              pending={publish.isPending}
              onPublish={() => publish.mutate()}
              onReset={() => { setResult(null); setLinks([]); }}
            />
          )}
        </section>

        <section className="relative min-h-[52vh] lg:min-h-0">
          <DispatchMap orders={orders} routes={result?.routes ?? []} selectedOrderId={selectedOrder} onMapClick={selected ? correctAt : undefined} />
          <div className="pointer-events-none absolute left-4 top-4 z-[500] flex flex-wrap gap-2">
            <MapBadge tone="teal">Tejgaon Hub</MapBadge>
            {result && <MapBadge tone={result.traffic_available ? "teal" : "coral"}>{result.traffic_available ? "TomTom traffic" : "No live traffic"}</MapBadge>}
            {selected && <MapBadge tone="amber">Click map to pin {selected.external_id}</MapBadge>}
          </div>
        </section>
      </main>
    </div>
  );
}

function UploadStep({ pending, onFile }: { pending: boolean; onFile: (file: File) => void }) {
  return (
    <div className="mx-auto max-w-xl py-8">
      <div className="mb-7 flex items-start justify-between gap-4">
        <div><Eyebrow>Morning run</Eyebrow><h2 className="mt-1 text-2xl font-bold">Import today’s orders</h2></div>
        <span className="font-mono text-xs text-mist">CSV / XLSX</span>
      </div>
      <label className="group flex min-h-56 cursor-pointer flex-col items-center justify-center border border-dashed border-[#526071] bg-[#1b232d] p-8 text-center transition-colors hover:border-amber">
        <Upload className="mb-4 h-8 w-8 text-amber" />
        <span className="font-semibold">Choose order file</span>
        <span className="mt-2 text-xs text-mist">Up to 1,000 rows · 5 MB</span>
        <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={pending} onChange={(event) => event.target.files?.[0] && onFile(event.target.files[0])} />
      </label>
      <div className="mt-5 grid grid-cols-3 border border-border bg-panel text-center text-xs">
        <Stat value="2" label="required columns" /><Stat value="10" label="max drivers" /><Stat value="30d" label="data retention" />
      </div>
    </div>
  );
}

function MappingStep({ uploaded, mapping, onChange, onBack, onContinue, pending }: {
  uploaded: DispatchImport; mapping: Record<string, string>; pending: boolean;
  onChange: (field: string, value: string) => void; onBack: () => void; onContinue: () => void;
}) {
  const ready = mapping.order_id && mapping.address;
  return (
    <div>
      <Eyebrow>Column mapping</Eyebrow>
      <div className="mt-1 flex items-end justify-between gap-4"><h2 className="text-2xl font-bold">Review column mapping</h2><span className="font-mono text-xs text-teal">{uploaded.row_count} orders</span></div>
      <div className="mt-6 divide-y divide-border border-y border-border">
        {fields.map(([key, label, required]) => (
          <label key={key} className="grid grid-cols-[1fr_1.2fr] items-center gap-3 py-3 text-sm">
            <span>{label}{required && <span className="ml-1 text-coral">*</span>}</span>
            <select value={mapping[key] ?? ""} onChange={(event) => onChange(key, event.target.value)} className="h-9 border border-input bg-[#11161d] px-2 text-sm">
              <option value="">Not included</option>
              {uploaded.headers.map((header) => <option key={header} value={header}>{header}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-5 flex justify-between"><Button variant="outline" onClick={onBack}>Back</Button><Button disabled={!ready || pending} onClick={onContinue}>{pending ? "Processing addresses..." : <>Process addresses <ChevronRight className="h-4 w-4" /></>}</Button></div>
    </div>
  );
}

function AddressProcessingStep({ rowCount }: { rowCount: number }) {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center text-center">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#465263] border-t-amber" aria-hidden="true" />
      <Eyebrow>Columns matched</Eyebrow>
      <h2 className="mt-2 text-xl font-bold">Processing {rowCount} addresses</h2>
      <p className="mt-2 text-xs text-mist">Checking locations before fleet setup</p>
    </div>
  );
}

function ReviewStep({ orders, unresolved, selectedId, onSelect, onBack, onAcceptEstimates }: {
  orders: DispatchOrder[]; unresolved: DispatchOrder[]; selectedId: string | null;
  onSelect: (id: string) => void; onBack: () => void; onAcceptEstimates: () => void;
}) {
  const estimates = unresolved.filter((order) => order.geocode_source === "area_estimate").length;
  return (
    <div>
      <Eyebrow>Address review</Eyebrow>
      <div className="mt-1 flex items-end justify-between"><h2 className="text-2xl font-bold">{unresolved.length} need attention</h2><span className="font-mono text-xs text-mist">{orders.length - unresolved.length}/{orders.length} ready</span></div>
      {estimates > 0 && <div className="mt-5 flex items-center justify-between gap-3 border border-amber/40 bg-amber/10 p-3 text-xs"><span>{estimates} neighborhood-level estimates</span><Button size="sm" variant="outline" onClick={onAcceptEstimates}>Accept estimates</Button></div>}
      <div className="mt-4 max-h-[58vh] divide-y divide-border overflow-y-auto border-y border-border">
        {unresolved.map((order) => (
          <button key={order.id} type="button" onClick={() => onSelect(order.id)} className={`flex w-full items-start gap-3 px-2 py-3 text-left ${selectedId === order.id ? "bg-amber/10" : "hover:bg-secondary/40"}`}>
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
            <span className="min-w-0 flex-1"><span className="block font-mono text-xs text-mist">{order.external_id}</span><span className="block truncate text-sm">{order.address}</span></span>
            <span className="text-[10px] uppercase text-mist">{order.lat === null ? "pin required" : "verify"}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between"><button type="button" onClick={onBack} className="text-xs text-mist underline-offset-4 hover:text-amber hover:underline">Review column mapping</button><span className="text-xs text-mist">Select an order, then click its map location</span></div>
    </div>
  );
}

function FleetStep({ orderCount, departure, vehicles, capacity, drivers, pending, onDeparture, onVehicles, onCapacity, onDriver, onBack, onRun }: {
  orderCount: number; departure: string; vehicles: number; capacity: number; drivers: string[]; pending: boolean;
  onDeparture: (v: string) => void; onVehicles: (v: number) => void; onCapacity: (v: number) => void;
  onDriver: (i: number, v: string) => void; onBack: () => void; onRun: () => void;
}) {
  const enough = vehicles * capacity >= orderCount;
  return (
    <div>
      <Eyebrow>Fleet setup</Eyebrow><h2 className="mt-1 text-2xl font-bold">Build the dispatch run</h2>
      <div className="mt-6 grid grid-cols-2 gap-4">
        <Field label="Departure"><Input type="datetime-local" value={departure} onChange={(e) => onDeparture(e.target.value)} /></Field>
        <Field label="Vehicles"><Input type="number" min={1} max={10} value={vehicles} onChange={(e) => onVehicles(Number(e.target.value))} /></Field>
        <Field label="Stops per vehicle"><Input type="number" min={1} max={100} value={capacity} onChange={(e) => onCapacity(Number(e.target.value))} /></Field>
        <div className={`border p-3 ${enough ? "border-teal/40 bg-teal/10" : "border-coral/40 bg-coral/10"}`}><div className="font-mono text-lg">{vehicles * capacity}</div><div className="text-xs text-mist">fleet stop capacity</div></div>
      </div>
      <div className="mt-6"><div className="mb-2 text-xs uppercase text-mist">Driver names</div><div className="grid grid-cols-2 gap-2">{drivers.slice(0, vehicles).map((driver, index) => <Input key={index} value={driver} aria-label={`Driver ${index + 1} name`} onChange={(e) => onDriver(index, e.target.value)} />)}</div></div>
      <div className="mt-6 border-l-2 border-amber bg-panel p-3 text-xs text-mist">Route time includes travel plus 5 minutes at each stop. Traffic is used only when a TomTom key is configured.</div>
      <div className="mt-5 flex items-center justify-between"><button type="button" onClick={onBack} className="text-xs text-mist underline-offset-4 hover:text-amber hover:underline">Review column mapping</button><Button disabled={!enough || pending} onClick={onRun}>{pending ? "Optimizing..." : <><Navigation className="h-4 w-4" /> Optimize routes</>}</Button></div>
    </div>
  );
}

function DispatchSummary({ result, links, pending, onPublish, onReset }: {
  result: DispatchResult; links: { driver_name: string; url: string }[]; pending: boolean; onPublish: () => void; onReset: () => void;
}) {
  return (
    <div>
      <Eyebrow>Dispatch ready</Eyebrow><div className="mt-1 flex items-end justify-between"><h2 className="text-2xl font-bold">{result.routes.length} driver routes</h2><span className={`text-xs ${result.traffic_available ? "text-teal" : "text-coral"}`}>{result.traffic_available ? "Traffic-aware" : "Estimated · no live traffic"}</span></div>
      <div className="mt-5 grid grid-cols-4 border border-border bg-panel text-center"><Stat value={String(result.totals.orders)} label="orders" /><Stat value={`${result.totals.distance_km}`} label="km" /><Stat value={`${result.totals.drive_time_min}`} label="drive min" /><Stat value={`${result.totals.traffic_delay_min}`} label="delay min" /></div>
      <div className="mt-4 max-h-[52vh] space-y-2 overflow-y-auto">
        {result.routes.map((route, index) => {
          const link = links.find((item) => item.driver_name === route.driver_name);
          return (
            <div key={route.vehicle_id} className="border border-border bg-panel p-3">
              <div className="flex items-start justify-between gap-3"><div><div className="font-semibold">{route.driver_name}</div><div className="mt-1 font-mono text-[11px] text-mist">{route.stops_count} stops · {route.distance_km} km · {route.drive_time_min + route.service_time_min} min</div></div><span className="font-mono text-xs text-teal">{route.capacity_utilization_pct}% load</span></div>
              {link && <a className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-amber hover:underline" href={`https://wa.me/?text=${encodeURIComponent(`${route.driver_name}: ${link.url}`)}`} target="_blank" rel="noreferrer"><Send className="h-4 w-4" /> Share on WhatsApp</a>}
              <div className="mt-2 flex gap-1">{route.stops.slice(0, 12).map((stop, stopIndex) => <span key={stop.id} title={stop.address} className="flex h-5 w-5 items-center justify-center bg-secondary font-mono text-[9px]">{stopIndex + 1}</span>)}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex justify-between"><Button variant="outline" onClick={onReset}>Edit fleet</Button><Button disabled={pending || links.length > 0} onClick={onPublish}>{links.length ? <><Check className="h-4 w-4" /> Links created</> : pending ? "Creating links..." : <><PackageCheck className="h-4 w-4" /> Publish to drivers</>}</Button></div>
    </div>
  );
}

function Eyebrow({ children }: { children: ReactNode }) { return <div className="font-mono text-[10px] uppercase text-amber">{children}</div>; }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="space-y-2"><span className="text-xs text-mist">{label}</span>{children}</label>; }
function Stat({ value, label }: { value: string; label: string }) { return <div className="border-r border-border p-3 last:border-r-0"><div className="font-mono text-lg">{value}</div><div className="text-[10px] uppercase text-mist">{label}</div></div>; }
function MapBadge({ tone, children }: { tone: "teal" | "amber" | "coral"; children: ReactNode }) { const colors = { teal: "border-teal/50 text-teal", amber: "border-amber/50 text-amber", coral: "border-coral/50 text-coral" }; return <span className={`border bg-[#151b23]/95 px-2 py-1 font-mono text-[10px] uppercase ${colors[tone]}`}>{children}</span>; }
