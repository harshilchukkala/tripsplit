"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { useTokens } from "@/lib/client/theme";
import type { Leg, Stop, TravelMode } from "@/lib/types";

type Point = [number, number];

/** Numbered pin styled by `.map-pin` in globals.css; ends (origin, destination) are filled. */
function pinIcon(n: number, end: boolean) {
  return L.divIcon({
    className: "",
    html: `<div class="map-pin" data-end="${end}">${n}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

const DASH: Partial<Record<TravelMode, string>> = { flight: "6 8", train: "12 6", ferry: "2 6" };

/** Fits the view to the pins whenever the set of points changes, and labels the map container. */
function MapSetup({ points, label }: { points: Point[]; label: string }) {
  const map = useMap();
  useEffect(() => {
    map.getContainer().setAttribute("aria-label", label);
  }, [map, label]);
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 9);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
  }, [map, points]);
  return null;
}

/** Leaflet map of the route (client only; imported with ssr:false). Line style hints at the travel mode. */
export default function RouteMap({ stops, legs }: { stops: Stop[]; legs: Leg[] }) {
  const { accent } = useTokens(["accent"]);
  const pins = stops.flatMap((s, i) =>
    s.lat != null && s.lng != null ? [{ stop: s, n: i + 1, at: [s.lat, s.lng] as Point, end: i === 0 || i === stops.length - 1 }] : [],
  );
  const pointsKey = pins.map((p) => p.at.join(",")).join(";");
  // Recompute only when coordinates change, so polling does not refit the view.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the coordinates string
  const points = useMemo(() => pins.map((p) => p.at), [pointsKey]);

  const segments = stops.slice(0, -1).flatMap((a, i) => {
    const b = stops[i + 1];
    if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return [];
    const mode = legs.find((l) => l.fromStopId === a.id && l.toStopId === b.id)?.mode ?? "car";
    return [
      {
        key: `${a.id}-${b.id}`,
        positions: [
          [a.lat, a.lng],
          [b.lat, b.lng],
        ] as Point[],
        dash: DASH[mode],
      },
    ];
  });

  const label = `Map of the route with ${pins.length} pinned stop${pins.length === 1 ? "" : "s"}`;

  return (
    <MapContainer
      center={points[0] ?? [22.5, 79]}
      zoom={points.length ? 6 : 4}
      scrollWheelZoom={false}
      className="h-full w-full"
      placeholder={<p className="p-4 text-sm text-muted">{label}. The map needs JavaScript to load.</p>}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapSetup points={points} label={label} />
      {accent &&
        segments.map((s) => (
          <Polyline key={s.key} positions={s.positions} pathOptions={{ color: accent, weight: 2, opacity: 0.9, dashArray: s.dash }} />
        ))}
      {pins.map((p) => (
        <Marker key={p.stop.id} position={p.at} icon={pinIcon(p.n, p.end)} title={`${p.n}. ${p.stop.name}`} alt={`${p.n}. ${p.stop.name}`}>
          <Tooltip direction="top" offset={[0, -12]}>
            {p.stop.name}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
