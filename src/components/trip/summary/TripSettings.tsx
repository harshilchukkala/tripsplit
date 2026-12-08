"use client";

import { useState } from "react";
import { Button, Section } from "@/components/ui";
import { fmtDay } from "@/lib/time";
import { useTripCtx } from "../ctx";
import { SettingsSheet } from "./SettingsSheet";

/** Admin-only block showing dates, currency and time zone, with a button to edit them. */
export function TripSettings() {
  const { state, closed } = useTripCtx();
  const [open, setOpen] = useState(false);
  const { trip } = state;
  return (
    <Section title="Trip settings">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink">
          {fmtDay(trip.startDate)} to {fmtDay(trip.endDate)} · {trip.currency} · {trip.timezone}
        </p>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)} disabled={closed}>
          Edit settings
        </Button>
      </div>
      {closed && <p className="mt-2 text-xs text-muted">Reopen the trip to change its settings.</p>}
      {open && <SettingsSheet onClose={() => setOpen(false)} />}
    </Section>
  );
}
