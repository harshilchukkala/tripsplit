"use client";

import { Rows } from "@/components/ui";
import { fmtShortDate } from "@/lib/time";
import { useTripCtx } from "../ctx";
import { CATEGORY_META } from "../meta";
import type { Involvement } from "./memberStats";

/** Expenses involving one person; each opens the expense sheet. */
export function MemberExpenses({ items, onOpen }: { items: Involvement[]; onOpen: (expenseId: string) => void }) {
  const { state, member, money } = useTripCtx();
  if (!items.length) return <p className="text-sm text-muted">Nothing logged yet.</p>;
  return (
    <Rows>
      {items.map(({ expense: e, share, paid }) => (
        <li key={e.id}>
          <button
            type="button"
            onClick={() => onOpen(e.id)}
            className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-surface"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] text-ink">{e.title}</span>
              <span className="block text-xs text-muted">
                {fmtShortDate(e.occurredAt, state.trip.timezone)} · {CATEGORY_META[e.category].label} · paid by{" "}
                {member(e.paidBy)?.name ?? "someone"}
              </span>
            </span>
            <span className="money shrink-0 text-right text-sm">
              {share > 0 && <span className="block text-ink">share {money(share)}</span>}
              {paid && <span className="block text-muted">paid {money(e.baseAmount)}</span>}
            </span>
          </button>
        </li>
      ))}
    </Rows>
  );
}
