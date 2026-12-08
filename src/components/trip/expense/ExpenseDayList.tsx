"use client";

import { useMemo } from "react";
import type { Expense } from "@/lib/types";
import { dayNumber, localDay } from "@/lib/money/summary";
import { fmtDay } from "@/lib/time";
import { Rows } from "@/components/ui";
import { useTripCtx } from "../ctx";
import { ExpenseRow } from "../ExpenseRow";

/** Group expenses (already sorted newest first) by calendar day in the trip's time zone. */
export function groupByDay(expenses: Expense[], timeZone: string): [day: string, items: Expense[]][] {
  const groups = new Map<string, Expense[]>();
  for (const e of expenses) {
    const d = localDay(e.occurredAt, timeZone);
    const list = groups.get(d);
    if (list) list.push(e);
    else groups.set(d, [e]);
  }
  return [...groups.entries()];
}

/** Expenses under "Fri, 12 Dec" headings with the trip day number and the day's total. */
export function ExpenseDayList({ expenses, headingLevel = 2 }: { expenses: Expense[]; headingLevel?: 2 | 3 }) {
  const { state, money } = useTripCtx();
  const { trip } = state;
  const groups = useMemo(() => groupByDay(expenses, trip.timezone), [expenses, trip.timezone]);
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <div className="space-y-8">
      {groups.map(([day, items]) => {
        const n = dayNumber(day, trip.startDate);
        const inTrip = n >= 1 && day <= trip.endDate;
        return (
          <section key={day}>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <Heading className="text-sm font-medium text-ink">
                {fmtDay(day)}
                {inTrip && <span className="ml-2 font-normal text-muted">Day {n}</span>}
              </Heading>
              <span className="money text-sm text-muted">
                <span className="sr-only">Day total </span>
                {money(items.reduce((a, e) => a + e.baseAmount, 0))}
              </span>
            </div>
            <Rows>
              {items.map((e) => (
                <li key={e.id}>
                  <ExpenseRow e={e} />
                </li>
              ))}
            </Rows>
          </section>
        );
      })}
    </div>
  );
}
