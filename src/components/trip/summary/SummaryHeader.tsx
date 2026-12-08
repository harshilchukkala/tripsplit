"use client";

import { useState } from "react";
import { Lock, LockOpen, Share2 } from "lucide-react";
import { Button, useConfirm, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { fmtShortDate } from "@/lib/time";
import { useTripCtx } from "../ctx";

/** "Live summary" or "Final summary · closed Fri, 12 Dec", with Share and the admin's Close / Reopen. */
export function SummaryHeader({ onShare }: { onShare: () => void }) {
  const { state, isAdmin, closed, mutate } = useTripCtx();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const { trip } = state;

  async function setStatus(status: "active" | "closed") {
    const ok = await confirm(
      status === "closed"
        ? {
            title: "Close the trip?",
            message: "Expenses and the route become read-only and the final settlement is generated. You can reopen it later.",
            confirmLabel: "Close trip",
          }
        : { title: "Reopen the trip?", message: "Everyone can edit expenses and the route again.", confirmLabel: "Reopen trip" },
    );
    if (!ok) return;
    setBusy(true);
    try {
      await mutate("", "PATCH", { status });
      toast("success", status === "closed" ? "Trip closed. Final settlement ready." : "Trip reopened");
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not update the trip");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-6 pt-6">
      <div className="max-w-prose">
        <h2 className="font-serif text-headline text-ink">
          {closed ? "Final summary" : "Live summary"}
          {closed && trip.closedAt && <span className="text-muted"> · closed {fmtShortDate(trip.closedAt, trip.timezone)}</span>}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {closed
            ? "The trip is locked. Use the settlement plan below to square up."
            : "Updates as expenses come in. The Trip Admin closes the trip at the end to lock it."}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onShare}>
          <Share2 className="size-4" strokeWidth={1.5} aria-hidden /> Share
        </Button>
        {isAdmin &&
          (closed ? (
            <Button variant="outline" onClick={() => setStatus("active")} loading={busy}>
              <LockOpen className="size-4" strokeWidth={1.5} aria-hidden /> Reopen
            </Button>
          ) : (
            <Button onClick={() => setStatus("closed")} loading={busy}>
              <Lock className="size-4" strokeWidth={1.5} aria-hidden /> Close trip
            </Button>
          ))}
      </div>
    </div>
  );
}
