"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Checkbox, Field, Select, Textarea, cx } from "@/components/ui";
import { useTripCtx } from "../ctx";
import type { ExpenseForm } from "./useExpenseForm";

/** Collapsible extras: the stop, the fixed-cost flag and notes. Open by default when any is set. */
export function MoreOptions({ form }: { form: ExpenseForm }) {
  const { state } = useTripCtx();
  const { values, set, stopId, setStop, existing } = form;
  const [open, setOpen] = useState(!!existing?.notes || values.isFixed);
  const panelId = useId();

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="-ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm font-medium text-muted hover:text-ink"
      >
        <ChevronDown className={cx("size-4 transition-transform duration-150", open && "rotate-180")} strokeWidth={1.5} aria-hidden /> More
        options
      </button>
      {open && (
        <div id={panelId} className="mt-2 space-y-4">
          <Field label="Stop" hint={stopId && !values.stopId ? "Picked from the date and the route." : undefined}>
            {(p) => (
              <Select {...p} value={stopId} onChange={(e) => setStop(e.target.value)}>
                <option value="">No stop</option>
                {state.stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Checkbox
            checked={values.isFixed}
            onChange={(v) => set({ isFixed: v })}
            label="Fixed cost"
            description="Booked in advance (hotel, cab, tickets) for a fixed list of people."
          />
          <Field label="Notes">
            {(p) => (
              <Textarea
                {...p}
                value={values.notes}
                onChange={(e) => set({ notes: e.target.value })}
                maxLength={1000}
                placeholder="Booking reference, what was included"
              />
            )}
          </Field>
        </div>
      )}
    </div>
  );
}
