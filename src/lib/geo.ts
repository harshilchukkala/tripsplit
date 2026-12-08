import type { TravelMode } from "./types";

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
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

export function estimateLeg(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }, mode: TravelMode) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const straight = haversineKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
  const m = MODEL[mode];
  const km = straight * m.factor;
  return { km, minutes: (km / m.kmh) * 60 + m.overheadMin };
}
