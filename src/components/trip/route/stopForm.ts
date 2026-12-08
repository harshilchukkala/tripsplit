import { fromLocalInput, toLocalInput } from "@/lib/time";
import type { Stop } from "@/lib/types";

/** The stop sheet's fields as typed: datetime-local strings in the trip's time zone and hours as text. */
export interface StopFormValues {
  name: string;
  arrive: string;
  depart: string;
  stayHours: string;
  notes: string;
}

export type StopFormErrors = Partial<Record<"name" | "depart" | "stay", string>>;

const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;

/** Hours shown with at most one decimal, without trailing zeros. */
const hours = (h: number) => String(+h.toFixed(1));

/** Field values for editing `stop`, or empty ones for a new stop. */
export function stopFormValues(stop: Stop | null, timezone: string): StopFormValues {
  return {
    name: stop?.name ?? "",
    arrive: toLocalInput(stop?.arriveAt ?? null, timezone),
    depart: toLocalInput(stop?.departAt ?? null, timezone),
    stayHours: stop?.stayMinutes != null ? hours(stop.stayMinutes / 60) : "",
    notes: stop?.notes ?? "",
  };
}

function instant(local: string, timezone: string): number | null {
  const iso = fromLocalInput(local, timezone);
  return iso ? Date.parse(iso) : null;
}

/** The departure that follows from the arrival and a new length of stay, or null if it cannot be worked out. */
export function departAfterStay(arrive: string, stayHours: string, timezone: string): string | null {
  const a = instant(arrive, timezone);
  const h = Number(stayHours);
  return a != null && h > 0 ? toLocalInput(new Date(a + h * HOUR_MS).toISOString(), timezone) : null;
}

/** The length of stay that follows from arrival and a new departure, or null if it cannot be worked out. */
export function stayBetween(arrive: string, depart: string, timezone: string): string | null {
  const a = instant(arrive, timezone);
  const d = instant(depart, timezone);
  return a != null && d != null && d >= a ? hours((d - a) / HOUR_MS) : null;
}

/** Hint under the length-of-stay field: the stay in days once it is a day or longer. */
export function stayHint(stayHours: string): string {
  const h = Number(stayHours);
  return h >= HOURS_PER_DAY ? `About ${hours(h / HOURS_PER_DAY)} days.` : "Fills in departure from arrival, or the other way round.";
}

export function validateStop(v: StopFormValues, timezone: string): StopFormErrors {
  const errors: StopFormErrors = {};
  if (!v.name.trim()) errors.name = "Give the stop a name.";
  const a = instant(v.arrive, timezone);
  const d = instant(v.depart, timezone);
  if (a != null && d != null && d < a) errors.depart = "Departure is before arrival.";
  if (v.stayHours.trim() && !(Number(v.stayHours) >= 0)) errors.stay = "Enter the stay in hours, for example 48.";
  return errors;
}

/** The request body for POST /stops and PATCH /stops/:id (coordinates are added by the caller). */
export function stopBody(v: StopFormValues, timezone: string) {
  return {
    name: v.name.trim(),
    arriveAt: fromLocalInput(v.arrive, timezone),
    departAt: fromLocalInput(v.depart, timezone),
    stayMinutes: v.stayHours.trim() ? Math.round(Number(v.stayHours) * 60) : null,
    notes: v.notes,
  };
}
