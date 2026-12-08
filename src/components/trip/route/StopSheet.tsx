"use client";

import { useState } from "react";
import { Button, Field, Input, Sheet, Textarea, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import type { Stop } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { PlaceField } from "./PlaceField";
import {
  departAfterStay,
  stayBetween,
  stayHint,
  stopBody,
  stopFormValues,
  validateStop,
  type StopFormErrors,
  type StopFormValues,
} from "./stopForm";
import { searchPlaces, usePlaceSearch, type Place } from "./usePlaceSearch";

type Coords = { lat: number | null; lng: number | null };

/** Coordinates of the picked suggestion, or of the best match for the typed name (null when none). */
async function resolveCoords(picked: Place | null, name: string): Promise<Coords> {
  const place = picked ?? (await searchPlaces(name)).places[0];
  return place ? { lat: place.lat, lng: place.lng } : { lat: null, lng: null };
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
  const [values, setValues] = useState(() => stopFormValues(stop, tz));
  const [picked, setPicked] = useState<Place | null>(
    stop?.lat != null && stop.lng != null ? { label: stop.name, lat: stop.lat, lng: stop.lng } : null,
  );
  const [typing, setTyping] = useState(false);
  const [errors, setErrors] = useState<StopFormErrors>({});
  const [busy, setBusy] = useState(false);
  const search = usePlaceSearch(values.name, typing);

  const set = (patch: Partial<StopFormValues>) => setValues((v) => ({ ...v, ...patch }));

  // Arrival, departure and length of stay stay consistent: editing one fills in the other.
  const setStay = (stayHours: string) => set({ stayHours, ...withValue("depart", departAfterStay(values.arrive, stayHours, tz)) });
  const setDepart = (depart: string) => set({ depart, ...withValue("stayHours", stayBetween(values.arrive, depart, tz)) });

  function type(name: string) {
    setPicked(null);
    setTyping(true);
    set({ name });
  }
  function pick(place: Place) {
    setPicked(place);
    setTyping(false);
    set({ name: place.label.split(",")[0] });
  }

  async function save() {
    const found = validateStop(values, tz);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = { ...stopBody(values, tz), ...(await resolveCoords(picked, values.name.trim())) };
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
        <PlaceField
          value={values.name}
          pinned={!!picked}
          search={search}
          error={errors.name}
          autoFocus={!stop}
          onType={type}
          onPick={pick}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Arrival">
            {(p) => <Input {...p} type="datetime-local" value={values.arrive} onChange={(e) => set({ arrive: e.target.value })} />}
          </Field>
          <Field label="Departure" error={errors.depart}>
            {(p) => <Input {...p} type="datetime-local" value={values.depart} onChange={(e) => setDepart(e.target.value)} />}
          </Field>
        </div>
        <Field label="Length of stay (hours)" error={errors.stay} hint={stayHint(values.stayHours)}>
          {(p) => <Input {...p} inputMode="decimal" value={values.stayHours} onChange={(e) => setStay(e.target.value)} placeholder="48" />}
        </Field>
        <Field label="Notes">
          {(p) => (
            <Textarea
              {...p}
              value={values.notes}
              onChange={(e) => set({ notes: e.target.value })}
              maxLength={2000}
              placeholder="Hotel, meeting point, things to book"
            />
          )}
        </Field>
      </div>
    </Sheet>
  );
}

/** `{ [key]: value }` when there is a value, else nothing to merge. */
function withValue<K extends string>(key: K, value: string | null): Partial<Record<K, string>> {
  return value == null ? {} : ({ [key]: value } as Record<K, string>);
}
