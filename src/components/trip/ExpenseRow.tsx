"use client";

import type { Expense } from "@/lib/types";
import { formatMoney } from "@/lib/money/currency";
import { fmtDate } from "@/lib/time";
import { Badge, cx } from "@/components/ui";
import { CATEGORY_META, useTripCtx } from "./ctx";

export function ExpenseRow({ e, showDate }: { e: Expense; showDate?: boolean }) {
  const { me, member, money, openExpense, state } = useTripCtx();
  const M = CATEGORY_META[e.category];
  const mine = e.splits.find((s) => s.memberId === me.id)?.share ?? 0;
  const paidByMe = e.paidBy === me.id;
  const delta = (paidByMe ? e.baseAmount : 0) - mine;
  const stop = e.stopId ? state.stops.find((s) => s.id === e.stopId) : null;
  return (
    <button onClick={() => openExpense(e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{ background: M.bg, color: M.color }}>
        <M.icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-medium">{e.title}</span>
          {e.isFixed && <Badge tone="violet">Fixed</Badge>}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {member(e.paidBy)?.name ?? "?"} paid · {e.splits.length === state.members.length ? "everyone" : `${e.splits.length} ${e.splits.length === 1 ? "person" : "people"}`}
          {stop ? ` · ${stop.name}` : ""}
          {showDate ? ` · ${fmtDate(e.occurredAt, state.trip.timezone)}` : ""}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-semibold tabular">{money(e.baseAmount)}</span>
        {e.currency !== state.trip.currency && <span className="block text-[11px] text-slate-400 tabular">{formatMoney(e.amount, e.currency)}</span>}
        {delta !== 0 ? (
          <span className={cx("block text-xs font-medium tabular", delta > 0 ? "text-emerald-700" : "text-rose-600")}>{delta > 0 ? `you lent ${money(delta)}` : `your share ${money(-delta)}`}</span>
        ) : (
          <span className="block text-xs text-slate-400">{mine ? "settled" : "not involved"}</span>
        )}
      </span>
    </button>
  );
}
