"use client";

import { Rows, Section } from "@/components/ui";
import { useTripCtx } from "../ctx";

/** Bookings made in advance (hotel, cab, tickets). Renders nothing when there are none. */
export function FixedCostList() {
  const { state, money, openExpense } = useTripCtx();
  const fixed = state.expenses.filter((e) => e.isFixed);
  if (!fixed.length) return null;
  return (
    <Section title="Fixed costs">
      <Rows>
        {fixed.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => openExpense(e.id)}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[15px] hover:bg-surface"
            >
              <span className="truncate text-ink">{e.title}</span>
              <span className="money shrink-0 text-ink">{money(e.baseAmount)}</span>
            </button>
          </li>
        ))}
      </Rows>
    </Section>
  );
}
