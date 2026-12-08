"use client";

import { useState } from "react";
import { useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import type { Stop, TravelMode } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { MODE_META } from "../meta";

/** Route mutations (reorder, remove, change travel mode) with a busy key and toasts. */
export function useRouteActions() {
  const { state, mutate } = useTripCtx();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    try {
      await fn();
      if (done) toast("success", done);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  /** Move the stop at `index` one place earlier (-1) or later (+1). */
  function move(index: number, dir: -1 | 1) {
    const { stops } = state;
    const stop = stops[index];
    const after = dir === -1 ? (index >= 2 ? stops[index - 2].id : null) : stops[index + 1]?.id;
    if (after === undefined) return;
    void run(
      `move-${stop.id}`,
      () => mutate(`/stops/${stop.id}`, "PATCH", { moveAfter: after }),
      `${stop.name} moved ${dir === -1 ? "earlier" : "later"}`,
    );
  }

  function remove(stop: Stop) {
    if (!window.confirm(`Remove ${stop.name} from the route?`)) return;
    void run(`del-${stop.id}`, () => mutate(`/stops/${stop.id}`, "DELETE"), `${stop.name} removed`);
  }

  function setMode(from: Stop, to: Stop, mode: TravelMode) {
    void run(
      `leg-${from.id}-${to.id}`,
      () => mutate("/legs", "PUT", { fromStopId: from.id, toStopId: to.id, mode }),
      `${from.name} to ${to.name} is now by ${MODE_META[mode].label.toLowerCase()}`,
    );
  }

  return { busy, move, remove, setMode };
}
