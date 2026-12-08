import type { Expense, Member, Payment } from "../types";

/** One member's running totals in base minor units. */
export interface Balance {
  memberId: string;
  paid: number; // total paid for group expenses
  consumed: number; // total share of expenses
  sent: number; // settle-up payments made
  received: number; // settle-up payments received
  net: number; // > 0: is owed money, < 0: owes money
}

/** Running balances, optionally as of a point in time. Pure and deterministic. */
export function computeBalances(members: Member[], expenses: Expense[], payments: Payment[], asOf?: string): Balance[] {
  const cut = asOf ? new Date(asOf).getTime() : Infinity;
  const map = new Map<string, Balance>();
  for (const m of members) map.set(m.id, { memberId: m.id, paid: 0, consumed: 0, sent: 0, received: 0, net: 0 });
  const get = (id: string) => {
    let b = map.get(id);
    if (!b) {
      b = { memberId: id, paid: 0, consumed: 0, sent: 0, received: 0, net: 0 };
      map.set(id, b);
    }
    return b;
  };
  for (const e of expenses) {
    if (new Date(e.occurredAt).getTime() > cut) continue;
    get(e.paidBy).paid += e.baseAmount;
    for (const s of e.splits) get(s.memberId).consumed += s.share;
  }
  for (const p of payments) {
    if (new Date(p.paidAt).getTime() > cut) continue;
    get(p.fromId).sent += p.amount;
    get(p.toId).received += p.amount;
  }
  const out = [...map.values()];
  for (const b of out) b.net = b.paid - b.consumed + b.sent - b.received;
  return out;
}
