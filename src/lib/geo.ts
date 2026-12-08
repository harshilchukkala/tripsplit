import type { TravelMode } from "./types";

const EARTH_RADIUS_KM = 6371;
const MINUTES_PER_HOUR = 60;

/** Degrees to radians. */
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** A point on the map. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** Great-circle distance between two points in kilometres. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(s));
}

/** Rough door-to-door estimates: straight-line distance x detour factor / average speed (+ fixed overhead). */
const MODEL: Record<TravelMode, { factor: number; kmh: number; overheadMin: number }> = {
  car: { factor: 1.3, kmh: 55, overheadMin: 0 },
  bus: { factor: 1.3, kmh: 42, overheadMin: 15 },
  train: { factor: 1.25, kmh: 58, overheadMin: 20 },
  flight: { factor: 1.05, kmh: 650, overheadMin: 150 },
  bike: { factor: 1.3, kmh: 40, overheadMin: 0 },
  walk: { factor: 1.25, kmh: 4.8, overheadMin: 0 },
  ferry: { factor: 1.15, kmh: 25, overheadMin: 30 },
  metro: { factor: 1.2, kmh: 32, overheadMin: 10 },
};

/** A stop whose coordinates may not be known yet. */
type MaybeLatLng = { lat: number | null; lng: number | null };

/** Rough distance and door-to-door time for a leg, or null when either end has no coordinates. */
export function estimateLeg(a: MaybeLatLng, b: MaybeLatLng, mode: TravelMode): { km: number; minutes: number } | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const straight = haversineKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
  const m = MODEL[mode];
  const km = straight * m.factor;
  return { km, minutes: (km / m.kmh) * MINUTES_PER_HOUR + m.overheadMin };
}
