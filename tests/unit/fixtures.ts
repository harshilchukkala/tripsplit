import { computeShares } from "@/lib/money/split";
import type { Category, Expense, Member, SplitType } from "@/lib/types";

/** A claimed member who joined at `joinedAt` and (optionally) left at `leftAt`. */
export function member(id: string, joinedAt = "2026-01-01T00:00:00Z", leftAt: string | null = null): Member {
  return { id, name: id, role: "member", claimed: true, joinedAt, leftAt, color: "#000", version: 1 };
}

let seq = 0;

/** An INR expense (base currency) with shares computed exactly like the server does. */
export function expense(
  paidBy: string,
  amount: number,
  participants: string[],
  opts: { occurredAt?: string; category?: Category; splitType?: SplitType; weights?: number[] } = {},
): Expense {
  const { occurredAt = "2026-01-02T12:00:00Z", category = "food", splitType = "equal", weights } = opts;
  const splits = computeShares(
    splitType,
    amount,
    amount,
    participants.map((memberId, i) => ({ memberId, weight: weights?.[i] ?? 1 })),
  );
  return {
    id: `e${++seq}`,
    title: `expense ${seq}`,
    amount,
    currency: "INR",
    fxRate: 1,
    baseAmount: amount,
    category,
    occurredAt,
    paidBy,
    splitType,
    isFixed: false,
    stopId: null,
    notes: "",
    splits,
    createdBy: null,
    version: 1,
    createdAt: occurredAt,
  };
}

/** Apply transfers to balances and return what is left per person. */
export function applyTransfers(
  nets: { id: string; net: number }[],
  transfers: { from: string; to: string; amount: number }[],
): Map<string, number> {
  const left = new Map(nets.map((x) => [x.id, x.net]));
  for (const t of transfers) {
    left.set(t.from, (left.get(t.from) ?? 0) + t.amount);
    left.set(t.to, (left.get(t.to) ?? 0) - t.amount);
  }
  return left;
}
