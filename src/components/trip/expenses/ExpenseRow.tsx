"use client";

import type { Expense } from "@/lib/types";
import { formatMoney } from "@/lib/money/currency";
import { fmtShortDate } from "@/lib/time";
import { cx } from "@/components/ui";
import { useTripCtx } from "../ctx";
import { CATEGORY_META, NET_TEXT, type NetTone } from "../meta";

/** What this expense means for me, in words: "you get back ₹900", "you owe ₹450", "not involved". */
export function myPart(e: Expense, meId: string, money: (minor: number) => string): { tone: NetTone; text: string } {
  const share = e.splits.find((s) => s.memberId === meId)?.share ?? 0;
  if (e.paidBy === meId) {
    const back = e.baseAmount - share;
    return back > 0 ? { tone: "owed", text: `you get back ${money(back)}` } : { tone: "square", text: "just you" };
  }
  return share > 0 ? { tone: "owe", text: `you owe ${money(share)}` } : { tone: "square", text: "not involved" };
}

/** Who an expense is split between, in words: "everyone", "you", "Riya" or "3 people". */
export function splitWith(e: Expense, memberCount: number, meId: string, nameOf: (id: string) => string | undefined): string {
  const n = e.splits.length;
  if (n === memberCount) return "everyone";
  if (n > 1) return `${n} people`;
  const only = e.splits[0]?.memberId;
  return only === meId ? "you" : (nameOf(only) ?? "1 person");
}

/**
 * One expense as a full-width button that opens it: category mark, title, "Riya paid · everyone · Udaipur",
 * the amount and my part. Callers place it inside a list item.
 */
export function ExpenseRow({ e, showDate }: { e: Expense; showDate?: boolean }) {
  const { me, member, money, openExpense, state } = useTripCtx();
  const M = CATEGORY_META[e.category];
  const part = myPart(e, me.id, money);
  const stop = e.stopId ? state.stops.find((s) => s.id === e.stopId) : null;
  const payer = e.paidBy === me.id ? "You" : (member(e.paidBy)?.name ?? "Someone");
  const who = splitWith(e, state.members.length, me.id, (id) => member(id)?.name);
  const meta = [`${payer} paid`, who, stop?.name, e.isFixed && "fixed cost", showDate && fmtShortDate(e.occurredAt, state.trip.timezone)]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
      type="button"
      onClick={() => openExpense(e.id)}
      className="flex min-h-16 w-full items-center gap-3 py-3 text-left transition-colors duration-150 hover:bg-surface"
    >
      <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-surface", M.text)}>
        <M.icon className="size-5" strokeWidth={1.5} aria-hidden />
        <span className="sr-only">{M.label}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-ink">{e.title}</span>
        <span className="mt-1 block truncate text-sm text-muted">{meta}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="money block text-[15px] font-medium text-ink">{money(e.baseAmount)}</span>
        {e.currency !== state.trip.currency && <span className="money block text-xs text-muted">{formatMoney(e.amount, e.currency)}</span>}
        <span className={cx("money mt-1 block text-xs", NET_TEXT[part.tone])}>{part.text}</span>
      </span>
    </button>
  );
}
