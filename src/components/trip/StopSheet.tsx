"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { Button, Field, Input, Sheet, Textarea, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { toZonedParts, zonedTime } from "@/lib/time";
import type { Stop } from "@/lib/types";
import { useTripCtx } from "./ctx";

type Place = { label: string; lat: number; lng: number };

async function geocode(q: string): Promise<Place[]> {
  try {
    const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    const d = await r.json();
    return d.results ?? [];
  } catch {
    return [];
  }
}

const toLocal = (iso: string | null, tz: string) => {
  if (!iso) return "";
  const p = toZonedParts(iso, tz);
  return `${p.date}T${p.time}`;
};
const fromLocal = (v: string, tz: string) => (v ? zonedTime(v.slice(0, 10), v.slice(11, 16), tz) : null);

export function StopSheet({ stop, afterStopId, insertLabel, onClose }: { stop: Stop | null; afterStopId?: string | null; insertLabel?: string; onClose: () => void }) {
  const { state, mutate } = useTripCtx();
  const toast = useToast();
  const tz = state.trip.timezone;
  const [name, setName] = useState(stop?.name ?? "");
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: stop?.lat ?? null, lng: stop?.lng ?? null });
  const [arrive, setArrive] = useState(toLocal(stop?.arriveAt ?? null, tz));
  const [depart, setDepart] = useState(toLocal(stop?.departAt ?? null, tz));
  const [stayH, setStayH] = useState(stop?.stayMinutes != null ? String(+(stop.stayMinutes / 60).toFixed(1)) : "");
  const [notes, setNotes] = useState(stop?.notes ?? "");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const picked = useRef(!!stop);

  useEffect(() => {
    if (picked.current || name.trim().length < 3) {
      setPlaces([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      setPlaces(await geocode(name));
      setSearching(false);
    }, 450);
    return () => clearTimeout(t);
  }, [name]);

  // Keep arrival, departure and length of stay consistent with each other.
  function onStay(v: string) {
    setStayH(v);
    const h = Number(v);
    if (arrive && h > 0) {
      const t = Date.parse(fromLocal(arrive, tz)!) + h * 3600000;
      setDepart(toLocal(new Date(t).toISOString(), tz));
    }
  }
  function onDepart(v: string) {
    setDepart(v);
    if (arrive && v) {
      const h = (Date.parse(fromLocal(v, tz)!) - Date.parse(fromLocal(arrive, tz)!)) / 3600000;
      if (h >= 0) setStayH(String(+h.toFixed(1)));
    }
  }

  async function save() {
    if (!name.trim()) return toast("error", "Give the stop a name");
    const a = fromLocal(arrive, tz);
    const d = fromLocal(depart, tz);
    if (a && d && Date.parse(d) < Date.parse(a)) return toast("error", "Departure is before arrival");
    setBusy(true);
    let { lat, lng } = coords;
    if ((lat == null || (stop && name.trim() !== stop.name)) && !picked.current) {
      const r = await geocode(name.trim());
      lat = r[0]?.lat ?? null;
      lng = r[0]?.lng ?? null;
    }
    const stayMinutes = stayH ? Math.round(Number(stayH) * 60) : null;
    const body = { name: name.trim(), lat, lng, arriveAt: a, departAt: d, stayMinutes: Number.isFinite(stayMinutes) ? stayMinutes : null, notes };
    try {
      if (stop) await mutate(`/stops/${stop.id}`, "PATCH", { ...body, version: stop.version });
      else await mutate("/stops", "POST", { ...body, afterStopId });
      toast("success", stop ? "Stop updated for everyone" : `${name.trim()} added to the route`);
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not save the stop");
      if (e instanceof ApiError && e.status === 409) onClose();
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={stop ? `Edit ${stop.name}` : insertLabel ?? "Add stop"}
      footer={
        <Button size="lg" className="w-full" onClick={save} loading={busy}>
          {stop ? "Save stop" : "Add to route"}
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Place">
          <div className="relative">
            <Input
              autoFocus={!stop}
              value={name}
              maxLength={80}
              onChange={(e) => {
                picked.current = false;
                setCoords({ lat: null, lng: null });
                setName(e.target.value);
              }}
              placeholder="Search a city or place"
            />
            {searching && <Loader2 className="absolute right-3 top-3 size-5 animate-spin text-slate-400" />}
          </div>
          {places.length > 0 && (
            <div className="mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
              {places.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
                  onClick={() => {
                    picked.current = true;
                    setName(p.label.split(",")[0]);
                    setCoords({ lat: p.lat, lng: p.lng });
                    setPlaces([]);
                  }}
                >
                  <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <span className="line-clamp-2">{p.label}</span>
                </button>
              ))}
            </div>
          )}
          <span className="mt-1 block text-xs text-slate-500">{coords.lat != null ? "Pinned on the map" : "Pick a suggestion to pin it on the map (optional)"}</span>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Arrival">
            <Input type="datetime-local" value={arrive} onChange={(e) => setArrive(e.target.value)} />
          </Field>
          <Field label="Departure">
            <Input type="datetime-local" value={depart} onChange={(e) => onDepart(e.target.value)} />
          </Field>
        </div>
        <Field label="Length of stay (hours)" hint={stayH && Number(stayH) >= 24 ? `About ${+(Number(stayH) / 24).toFixed(1)} days` : "Fills in departure from arrival, or the other way round."}>
          <Input inputMode="decimal" value={stayH} onChange={(e) => onStay(e.target.value)} placeholder="e.g. 48" />
        </Field>
        <Field label="Notes">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Hotel, meeting point, things to book..." />
        </Field>
      </div>
    </Sheet>
  );
}
