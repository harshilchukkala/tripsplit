"use client";

import { useId, useState } from "react";
import { MapPin } from "lucide-react";
import { Button, Field, Input, Sheet, Textarea, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { fromLocalInput, toLocalInput } from "@/lib/time";
import type { Stop } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { searchPlaces, usePlaceSearch, type Place } from "./usePlaceSearch";

type Errors = Partial<Record<"name" | "depart" | "stay", string>>;
const HOUR = 3_600_000;

function SearchStatusLine({ status, count, error }: { status: string; count: number; error?: string }) {
  const text =
    status === "searching"
      ? "Searching places..."
      : status === "done"
        ? (error ?? (count ? `${count} places found` : "No places found. You can still add it by name."))
        : "";
  return (
    <p aria-live="polite" className="mt-2 min-h-4 text-xs text-muted">
      {text}
    </p>
  );
}

/** Add or edit a stop: place search with map pin, arrival/departure/stay kept consistent, and notes. */
export function StopSheet({
  stop,
  afterStopId,
  insertLabel,
  onClose,
}: {
  stop: Stop | null;
  afterStopId?: string | null;
  insertLabel?: string;
  onClose: () => void;
}) {
  const { state, mutate } = useTripCtx();
  const toast = useToast();
  const tz = state.trip.timezone;
  const listId = useId();
  const [name, setName] = useState(stop?.name ?? "");
  const [picked, setPicked] = useState<Place | null>(
    stop?.lat != null && stop.lng != null ? { label: stop.name, lat: stop.lat, lng: stop.lng } : null,
  );
  const [typing, setTyping] = useState(false);
  const [arrive, setArrive] = useState(toLocalInput(stop?.arriveAt ?? null, tz));
  const [depart, setDepart] = useState(toLocalInput(stop?.departAt ?? null, tz));
  const [stayH, setStayH] = useState(stop?.stayMinutes != null ? String(+(stop.stayMinutes / 60).toFixed(1)) : "");
  const [notes, setNotes] = useState(stop?.notes ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const search = usePlaceSearch(name, typing);

  const instant = (v: string) => {
    const iso = fromLocalInput(v, tz);
    return iso ? Date.parse(iso) : null;
  };

  // Keep arrival, departure and length of stay consistent with each other.
  function onStay(v: string) {
    setStayH(v);
    const h = Number(v);
    const a = instant(arrive);
    if (a != null && h > 0) setDepart(toLocalInput(new Date(a + h * HOUR).toISOString(), tz));
  }
  function onDepart(v: string) {
    setDepart(v);
    const a = instant(arrive);
    const d = instant(v);
    if (a != null && d != null && d >= a) setStayH(String(+((d - a) / HOUR).toFixed(1)));
  }

  function pick(p: Place) {
    setPicked(p);
    setTyping(false);
    setName(p.label.split(",")[0]);
  }

  function validate(): Errors {
    const e: Errors = {};
    if (!name.trim()) e.name = "Give the stop a name.";
    const a = instant(arrive);
    const d = instant(depart);
    if (a != null && d != null && d < a) e.depart = "Departure is before arrival.";
    if (stayH.trim() && !(Number(stayH) >= 0)) e.stay = "Enter the stay in hours, for example 48.";
    return e;
  }

  async function save() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    let coords = picked ? { lat: picked.lat, lng: picked.lng } : { lat: null as number | null, lng: null as number | null };
    if (!picked) {
      const best = (await searchPlaces(name.trim())).places[0];
      if (best) coords = { lat: best.lat, lng: best.lng };
    }
    const body = {
      name: name.trim(),
      ...coords,
      arriveAt: fromLocalInput(arrive, tz),
      departAt: fromLocalInput(depart, tz),
      stayMinutes: stayH.trim() ? Math.round(Number(stayH) * 60) : null,
      notes,
    };
    try {
      if (stop) await mutate(`/stops/${stop.id}`, "PATCH", { ...body, version: stop.version });
      else await mutate("/stops", "POST", { ...body, afterStopId });
      toast("success", stop ? "Stop updated for everyone" : `${body.name} added to the route`);
      onClose();
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not save the stop");
      if (err instanceof ApiError && err.status === 409) onClose();
      setBusy(false);
    }
  }

  const stayDays =
    Number(stayH) >= 24 ? `About ${+(Number(stayH) / 24).toFixed(1)} days.` : "Fills in departure from arrival, or the other way round.";

  return (
    <Sheet
      open
      onClose={onClose}
      title={stop ? `Edit ${stop.name}` : (insertLabel ?? "Add a stop")}
      footer={
        <Button size="lg" className="w-full" onClick={save} loading={busy}>
          {stop ? "Save stop" : "Add to route"}
        </Button>
      }
    >
      <div className="space-y-6">
        <div>
          <Field
            label="Place"
            error={errors.name}
            hint={picked ? "Pinned on the map." : "Pick a suggestion to pin it on the map (optional)."}
          >
            {(p) => (
              <Input
                {...p}
                autoFocus={!stop}
                autoComplete="off"
                value={name}
                maxLength={80}
                aria-controls={search.places.length ? listId : undefined}
                onChange={(e) => {
                  setPicked(null);
                  setTyping(true);
                  setName(e.target.value);
                }}
                placeholder="Search a city or place"
              />
            )}
          </Field>
          <SearchStatusLine status={search.status} count={search.places.length} error={search.error} />
          {search.places.length > 0 && (
            <ul
              id={listId}
              aria-label="Place suggestions"
              className="mt-1 divide-y divide-hairline rounded-[var(--radius-control)] border border-hairline"
            >
              {search.places.map((p) => (
                <li key={`${p.lat},${p.lng}`}>
                  <button
                    type="button"
                    onClick={() => pick(p)}
                    className="flex min-h-11 w-full items-start gap-3 px-3 py-2 text-left text-sm text-ink hover:bg-surface"
                  >
                    <MapPin className="mt-0.5 size-4 shrink-0 text-muted" strokeWidth={1.5} aria-hidden />
                    <span className="line-clamp-2">{p.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Arrival">
            {(p) => <Input {...p} type="datetime-local" value={arrive} onChange={(e) => setArrive(e.target.value)} />}
          </Field>
          <Field label="Departure" error={errors.depart}>
            {(p) => <Input {...p} type="datetime-local" value={depart} onChange={(e) => onDepart(e.target.value)} />}
          </Field>
        </div>
        <Field label="Length of stay (hours)" error={errors.stay} hint={stayDays}>
          {(p) => <Input {...p} inputMode="decimal" value={stayH} onChange={(e) => onStay(e.target.value)} placeholder="48" />}
        </Field>
        <Field label="Notes">
          {(p) => (
            <Textarea
              {...p}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              placeholder="Hotel, meeting point, things to book"
            />
          )}
        </Field>
      </div>
    </Sheet>
  );
}
