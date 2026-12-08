"use client";

import type { Category } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { CATEGORY_META } from "../meta";

/** Labelled hairline bars of one person's share per category. Label, percentage and amount are text, not colour alone. */
export function CategoryShares({ shares }: { shares: { category: Category; amount: number }[] }) {
  const { money } = useTripCtx();
  const total = shares.reduce((a, s) => a + s.amount, 0);
  if (!total) return <p className="text-sm text-muted">No shared costs yet.</p>;
  const max = shares[0]?.amount ?? 1;
  return (
    <ul className="space-y-3">
      {shares.map((s) => {
        const meta = CATEGORY_META[s.category];
        return (
          <li key={s.category}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-ink">{meta.label}</span>
              <span className="money text-muted">
                {Math.round((s.amount / total) * 100)}% · <span className="text-ink">{money(s.amount)}</span>
              </span>
            </div>
            <div aria-hidden className="mt-1 h-0.5 bg-hairline">
              <div className={`h-full ${meta.dot}`} style={{ width: `${(s.amount / max) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
