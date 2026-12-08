"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/client/api";
import { activeToken } from "@/lib/client/session";

/** Response of POST /api/trips/:id/suggest. Suggestions only, never used for money. */
export interface StopIdeas {
  source: "gemini" | "guide";
  summary: string;
  places: string[];
  food: string[];
  tips: string[];
  stayHint?: string;
}

export type IdeasState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; ideas: StopIdeas };

/** Per-stop place and food suggestions, loaded on demand. */
export function useStopIdeas(tripId: string) {
  const [byStop, setByStop] = useState<Record<string, IdeasState>>({});

  async function load(stopId: string, refresh = false) {
    setByStop((x) => ({ ...x, [stopId]: { status: "loading" } }));
    try {
      const ideas = await api<StopIdeas>(`/api/trips/${tripId}/suggest`, { body: { stopId, refresh }, token: activeToken(tripId) });
      setByStop((x) => ({ ...x, [stopId]: { status: "ready", ideas } }));
    } catch (e) {
      setByStop((x) => ({
        ...x,
        [stopId]: { status: "error", message: e instanceof ApiError ? e.message : "Suggestions are unavailable right now." },
      }));
    }
  }

  function hide(stopId: string) {
    setByStop((x) => {
      const next = { ...x };
      delete next[stopId];
      return next;
    });
  }

  return { byStop, load, hide };
}
