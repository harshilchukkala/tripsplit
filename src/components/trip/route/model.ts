import { estimateLeg } from "@/lib/geo";
import { fmtDuration, fmtShortDate, fmtTime } from "@/lib/time";
import type { Leg, Stop, TravelMode } from "@/lib/types";

/** A pair of consecutive stops with the chosen travel mode and a rough distance/time estimate. */
export interface LegInfo {
  from: Stop;
  to: Stop;
  mode: TravelMode;
  estimate: { km: number; minutes: number } | null;
}

/** Consecutive stop pairs in route order. Missing legs default to car. */
export function buildLegs(stops: Stop[], legs: Leg[]): LegInfo[] {
  const out: LegInfo[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const from = stops[i];
    const to = stops[i + 1];
    const mode = legs.find((l) => l.fromStopId === from.id && l.toStopId === to.id)?.mode ?? "car";
    out.push({ from, to, mode, estimate: estimateLeg(from, to, mode) });
  }
  return out;
}

/** Total estimated distance and travel time over the legs that have coordinates. */
export function routeTotals(legs: LegInfo[]): { km: number; minutes: number } {
  return legs.reduce((t, l) => (l.estimate ? { km: t.km + l.estimate.km, minutes: t.minutes + l.estimate.minutes } : t), {
    km: 0,
    minutes: 0,
  });
}

export const fmtKm = (km: number) => `${Math.round(km).toLocaleString("en-IN")} km`;

/** "~294 km · ~5h 24m" */
export const fmtEstimate = (e: { km: number; minutes: number }) => `~${fmtKm(e.km)} · ~${fmtDuration(e.minutes)}`;

/** "Fri, 12 Dec, 7:30 pm" in the trip's time zone. */
export const fmtStopTime = (iso: string, timeZone: string) => `${fmtShortDate(iso, timeZone)}, ${fmtTime(iso, timeZone)}`;
