import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  pin: { lat: number; lng: number };
  weight: number;
  onWeightChange: (w: number) => void;
  onSubmit: () => void;
  onClose: () => void;
  isPending: boolean;
  delta: { distance_km_change: number; duration_min_change: number } | null;
  error: string | null;
  onClearSimulation: () => void;
  hasActiveSim: boolean;
}

export function SimulatorForm({
  pin,
  weight,
  onWeightChange,
  onSubmit,
  onClose,
  isPending,
  delta,
  error,
  onClearSimulation,
  hasActiveSim,
}: Props) {
  return (
    <div className="rounded-md border border-amber/40 bg-panel p-3 shadow-lg">
      <header className="mb-2 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">Hypothetical order</h3>
          <p className="font-mono text-[11px] text-mist">
            {pin.lat.toFixed(4)}, {pin.lng.toFixed(4)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close simulator"
          className="rounded p-1 text-mist hover:bg-secondary"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <label className="mb-1 block text-[11px] uppercase tracking-wider text-mist">Package weight (kg)</label>
      <Input
        type="number"
        min={0.1}
        step={0.1}
        value={weight}
        onChange={(e) => onWeightChange(Number(e.target.value))}
        className="mb-2 h-9 font-mono"
      />

      <div className="flex gap-2">
        <Button onClick={onSubmit} disabled={isPending} className="flex-1 bg-amber text-ink hover:bg-amber/90">
          {isPending ? "Testing this order..." : "Test this order"}
        </Button>
        {hasActiveSim && (
          <Button variant="outline" onClick={onClearSimulation}>
            Clear simulation
          </Button>
        )}
      </div>

      {delta && (
        <div className="mt-3 rounded-sm border border-border bg-secondary px-2 py-1.5 font-mono text-xs">
          <span className={delta.distance_km_change >= 0 ? "text-coral" : "text-teal"}>
            {delta.distance_km_change >= 0 ? "+" : ""}
            {delta.distance_km_change} km
          </span>
          <span className="mx-2 text-mist">·</span>
          <span className={delta.duration_min_change >= 0 ? "text-coral" : "text-teal"}>
            {delta.duration_min_change >= 0 ? "+" : ""}
            {delta.duration_min_change} min
          </span>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-coral">{error}</p>}
    </div>
  );
}

export function useSimulatorWeight() {
  return useState(2.0);
}
