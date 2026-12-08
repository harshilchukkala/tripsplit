"use client";

import { useEffect, useState } from "react";

export interface Place {
  label: string;
  lat: number;
  lng: number;
}

/** Place search via /api/geocode (OpenStreetMap). Never throws: failures return an error message. */
export async function searchPlaces(q: string): Promise<{ places: Place[]; error?: string }> {
  try {
    const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    const d = (await r.json()) as { results?: Place[]; error?: string };
    return { places: d.results ?? [], error: d.error };
  } catch {
    return { places: [], error: "Place search is unavailable right now" };
  }
}

export type SearchStatus = "idle" | "searching" | "done";

/** Current suggestions for the typed query, and whether a search is running. */
export interface PlaceSearch {
  places: Place[];
  status: SearchStatus;
  error?: string;
}

/** Debounced suggestions for `query` while `enabled` (the user is typing, not after picking one). */
export function usePlaceSearch(query: string, enabled: boolean): PlaceSearch {
  const [places, setPlaces] = useState<Place[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [error, setError] = useState<string | undefined>();
  const q = query.trim();
  const active = enabled && q.length >= 3;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setStatus("searching");
      const r = await searchPlaces(q);
      if (cancelled) return;
      setPlaces(r.places);
      setError(r.error);
      setStatus("done");
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, active]);

  return { places: active ? places : [], status: active ? status : "idle", error: active ? error : undefined };
}
