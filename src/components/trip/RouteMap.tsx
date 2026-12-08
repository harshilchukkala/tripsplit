"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { useEffect } from "react";
import type { Leg, Stop } from "@/lib/types";

function numberIcon(n: number, end: boolean) {
  return L.divIcon({
    className: "",
    html: `<div style="width:28px;height:28px;border-radius:999px;background:${end ? "#0b8075" : "#fff"};color:${end ? "#fff" : "#0b8075"};border:2px solid #0b8075;display:flex;align-items:center;justify-content:center;font:600 12px system-ui;box-shadow:0 2px 6px rgba(0,0,0,.25)">${n}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 9);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [30, 30] });
  }, [map, points]);
  return null;
}

export default function RouteMap({ stops, legs }: { stops: Stop[]; legs: Leg[] }) {
  const located = stops.map((s, i) => ({ s, i })).filter(({ s }) => s.lat != null && s.lng != null);
  const points = located.map(({ s }) => [s.lat!, s.lng!] as [number, number]);
  const segments: { from: [number, number]; to: [number, number]; mode: string }[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (a.lat == null || b.lat == null || a.lng == null || b.lng == null) continue;
    segments.push({ from: [a.lat, a.lng], to: [b.lat, b.lng], mode: legs.find((l) => l.fromStopId === a.id && l.toStopId === b.id)?.mode ?? "car" });
  }
  return (
    <MapContainer center={points[0] ?? [22.5, 79]} zoom={points.length ? 6 : 4} scrollWheelZoom={false} className="h-full w-full" attributionControl>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Fit points={points} />
      {segments.map((seg, i) => (
        <Polyline key={i} positions={[seg.from, seg.to]} pathOptions={{ color: "#0b8075", weight: 3, opacity: 0.85, dashArray: seg.mode === "flight" ? "6 8" : seg.mode === "train" ? "12 6" : undefined }} />
      ))}
      {located.map(({ s, i }) => (
        <Marker key={s.id} position={[s.lat!, s.lng!]} icon={numberIcon(i + 1, i === 0 || i === stops.length - 1)}>
          <Tooltip direction="top" offset={[0, -12]}>
            {s.name}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
