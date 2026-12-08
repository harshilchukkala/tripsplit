"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TripState } from "../types";
import { api, ApiError } from "./api";
import { activeToken, updateTripName } from "./session";

/** How often to ask the server whether anything changed. The check is one tiny query. */
const POLL_MS = 3000;

export interface UseTrip {
  state: TripState | null;
  error: ApiError | null;
  /** A full reload is in flight. */
  syncing: boolean;
  /** False after a failed poll, until the next one succeeds. */
  connected: boolean;
  reload: () => Promise<void>;
  /** Run a write against /api/trips/:id{path} as the active identity, then refresh everyone. */
  mutate: <T>(path: string, method: string, body?: unknown) => Promise<T>;
  /** Reload after the active identity on this device changed. */
  switchIdentity: () => void;
}

/**
 * Loads the shared trip state and keeps it in sync: polls a tiny `rev` endpoint every few seconds
 * (and on tab focus or a broadcast from another tab) and refetches only when someone changed something.
 */
export function useTrip(tripId: string): UseTrip {
  const [state, setState] = useState<TripState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connected, setConnected] = useState(true);
  const [identity, setIdentity] = useState(0);
  const rev = useRef(-1);
  const channel = useRef<BroadcastChannel | null>(null);

  const load = useCallback(async () => {
    const token = activeToken(tripId);
    if (!token) {
      setError(new ApiError(401, "You have not joined this trip on this device."));
      return;
    }
    setSyncing(true);
    try {
      const s = await api<TripState>(`/api/trips/${tripId}`, { token });
      rev.current = s.trip.rev;
      setState(s);
      setError(null);
      setConnected(true);
      updateTripName(tripId, s.trip.name);
    } catch (e) {
      if (e instanceof ApiError) setError(e);
    } finally {
      setSyncing(false);
    }
  }, [tripId]);

  const check = useCallback(async () => {
    const token = activeToken(tripId);
    if (!token || document.visibilityState === "hidden") return;
    try {
      const r = await api<{ rev: number }>(`/api/trips/${tripId}/rev`, { token });
      setConnected(true);
      if (r.rev !== rev.current) await load();
    } catch {
      setConnected(false); // transient: the next tick retries
    }
  }, [tripId, load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch (and refetch on identity switch) is the point of this effect
    load();
  }, [load, identity]);

  useEffect(() => {
    const id = setInterval(check, POLL_MS);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel(`tripsplit:${tripId}`);
      channel.current.onmessage = () => load();
    }
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      channel.current?.close();
      channel.current = null;
    };
  }, [check, load, tripId]);

  const mutate = useCallback(
    async <T>(path: string, method: string, body?: unknown): Promise<T> => {
      const token = activeToken(tripId);
      try {
        const out = await api<T>(`/api/trips/${tripId}${path}`, { method, body, token });
        await load();
        channel.current?.postMessage("changed");
        return out;
      } catch (e) {
        // Someone else changed the same thing: pull their version so the user sees it.
        if (e instanceof ApiError && e.status === 409) await load();
        throw e;
      }
    },
    [tripId, load],
  );

  const switchIdentity = useCallback(() => setIdentity((n) => n + 1), []);

  return { state, error, syncing, connected, reload: load, mutate, switchIdentity };
}
