"use client";

import { Amount } from "@/components/ui";
import type { TripSummary } from "@/lib/money/summary";
import { useTripCtx } from "../ctx";

function Figure({ label, value, note }: { label: string; value: number | null; note?: string }) {
  const { money } = useTripCtx();
  return (
    <div className="border-t border-hairline py-4 pr-4 lg:border-l lg:border-t-0 lg:pl-6 lg:first:border-l-0 lg:first:pl-0">
      <dt className="text-label font-medium uppercase text-muted">{label}</dt>
      <dd className="mt-2">
        {value == null ? (
          <span className="font-serif text-headline text-muted">None</span>
        ) : (
          <Amount value={value} format={money} className="font-serif text-headline text-ink" />
        )}
        {note && <span className="mt-1 block truncate text-xs text-muted">{note}</span>}
      </dd>
    </div>
  );
}

/** Total, per person, per day and biggest expense as large serif figures in one hairline-separated row. */
export function KeyFigures({ summary, people, days }: { summary: TripSummary; people: number; days: number }) {
  return (
    <dl className="grid grid-cols-2 border-b border-hairline lg:grid-cols-4 lg:border-t">
      <Figure
        label="Total trip cost"
        value={summary.total}
        note={`${summary.expenseCount} expense${summary.expenseCount === 1 ? "" : "s"}`}
      />
      <Figure label="Per person" value={people ? Math.round(summary.total / people) : 0} note={`${people} people`} />
      <Figure label="Per day" value={Math.round(summary.total / Math.max(1, days))} note={`${days} day${days === 1 ? "" : "s"}`} />
      <Figure label="Biggest expense" value={summary.biggest?.baseAmount ?? null} note={summary.biggest?.title} />
    </dl>
  );
}
