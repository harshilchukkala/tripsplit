"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchSummaries, type TripSummaryItem } from "@/lib/client/api";
import { forgetTrip, listSessions, type TripSession } from "@/lib/client/session";

export type SavedTrip = { id: string; session: TripSession };

/**
 * Trips saved on this device plus their live summaries (name, dates, members, my balance).
 * `saved` is null until localStorage has been read (after hydration); `summaries` is null while loading.
 */
export function useSavedTrips() {
  const [saved, setSaved] = useState<SavedTrip[] | null>(null);
  const [summaries, setSummaries] = useState<Map<string, TripSummaryItem> | null>(null);

  useEffect(() => {
    const list = listSessions().map(([id, session]) => ({ id, session }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
    setSaved(list);
    const items = list.flatMap(({ id, session }) => {
      const token = session.tokens[session.active]?.token;
      return token ? [{ tripId: id, token }] : [];
    });
    let cancelled = false;
    fetchSummaries(items)
      .then((rows) => !cancelled && setSummaries(new Map(rows.map((r) => [r.tripId, r]))))
      .catch(() => !cancelled && setSummaries(new Map()));
    return () => {
      cancelled = true;
    };
  }, []);

  const forget = useCallback((id: string) => {
    forgetTrip(id);
    setSaved((list) => list?.filter((t) => t.id !== id) ?? null);
  }, []);

  return { saved, summaries, forget };
}
