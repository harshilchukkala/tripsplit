import type { Category, Expense, Member, Payment } from "../types";
import { CATEGORIES } from "../types";
import { computeBalances } from "./balances";
import { settle, type Transfer } from "./settle";

/** YYYY-MM-DD of an instant in the trip's time zone. */
export function localDay(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** Milliseconds in one calendar day (dates here are UTC midnights, so no DST drift). */
const MS_PER_DAY = 86_400_000;

/** 1-based trip day of a YYYY-MM-DD date, counting `startDate` as day 1. */
export function dayNumber(day: string, startDate: string): number {
  const d = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  const s = Date.UTC(+startDate.slice(0, 4), +startDate.slice(5, 7) - 1, +startDate.slice(8, 10));
  return Math.round((d - s) / MS_PER_DAY) + 1;
}

/** End-of-trip numbers: totals, charts, paid vs consumed per person and the settlement. */
export interface TripSummary {
  total: number;
  byCategory: { category: Category; amount: number }[];
  byDay: { day: string; dayNo: number; amount: number; cumulative: number }[];
  perPerson: { memberId: string; paid: number; consumed: number; net: number; sent: number; received: number }[];
  settlement: Transfer[];
  expenseCount: number;
  biggest: Expense | null;
}

/** Builds the trip summary from the full trip data. Pure; amounts are base-currency minor units. */
export function summarize(members: Member[], expenses: Expense[], payments: Payment[], startDate: string, timeZone: string): TripSummary {
  const total = expenses.reduce((a, e) => a + e.baseAmount, 0);
  const cat = new Map<Category, number>();
  for (const c of CATEGORIES) cat.set(c, 0);
  const days = new Map<string, number>();
  for (const e of expenses) {
    cat.set(e.category, (cat.get(e.category) ?? 0) + e.baseAmount);
    const d = localDay(e.occurredAt, timeZone);
    days.set(d, (days.get(d) ?? 0) + e.baseAmount);
  }
  let run = 0;
  const byDay = [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, amount]) => {
      run += amount;
      return { day, dayNo: dayNumber(day, startDate), amount, cumulative: run };
    });
  const balances = computeBalances(members, expenses, payments);
  const order = new Map(members.map((m, i) => [m.id, i]));
  balances.sort((a, b) => (order.get(a.memberId) ?? 0) - (order.get(b.memberId) ?? 0));
  return {
    total,
    byCategory: [...cat.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    byDay,
    perPerson: balances.map((b) => ({
      memberId: b.memberId,
      paid: b.paid,
      consumed: b.consumed,
      net: b.net,
      sent: b.sent,
      received: b.received,
    })),
    settlement: settle(balances.map((b) => ({ id: b.memberId, net: b.net }))),
    expenseCount: expenses.length,
    biggest: expenses.reduce<Expense | null>((m, e) => (!m || e.baseAmount > m.baseAmount ? e : m), null),
  };
}
