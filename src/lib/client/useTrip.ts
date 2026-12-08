"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TripState } from "../types";
import { api, ApiError } from "./api";
import { activeToken, updateTripName } from "./session";

const POLL_MS = 3000;

/**
 * Loads the shared trip state and keeps it in sync: polls a tiny `rev` endpoint every few seconds
 * (and on tab focus / other-tab broadcasts) and refetches only when someone changed something.
 */
export function useTrip(tripId: string) {
  const [state, setState] = useState<TripState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connected, setConnected] = useState(true);
  const [identity, setIdentity] = useState(0);
  const rev = useRef<number>(-1);
  const channel = useRef<BroadcastChannel | null>(null);

  const load = useCallback(async () => {
    const token = activeToken(tripId);
    if (!token) {
      setError(new ApiError(401, "You have not joined this trip on this device."));
      return;
    }
    try {
      setSyncing(true);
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
      setConnected(false); // transient; next tick retries
    }
  }, [tripId, load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
    };
  }, [check, load, tripId]);

  /** Run a write against the API with the active identity, then refresh everyone. */
  const mutate = useCallback(
    async <T,>(path: string, method: string, body?: unknown): Promise<T> => {
      const token = activeToken(tripId);
      try {
        const out = await api<T>(`/api/trips/${tripId}${path}`, { method, body, token });
        await load();
        channel.current?.postMessage("changed");
        return out;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) await load();
        throw e;
      }
    },
    [tripId, load],
  );

  return { state, error, syncing, connected, reload: load, mutate, switchIdentity: () => setIdentity((n) => n + 1) };
}
