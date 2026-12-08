/**
 * Pure helpers behind the expense form: initial values, weight parsing, the live split preview
 * and the "left to assign" indicator. No React here, so the rules are easy to read and test.
 */

import type { Category, Expense, SplitType, Stop } from "@/lib/types";
import { minorDigits, toMinor } from "@/lib/money/currency";
import { computeShares } from "@/lib/money/split";
import { toZonedParts, zonedTime } from "@/lib/time";

export interface ExpenseFormValues {
  /** Amount as typed, in `currency`. */
  amount: string;
  currency: string;
  /** 1 unit of `currency` in the trip's base currency, as typed. */
  fx: string;
  title: string;
  category: Category;
  paidBy: string;
  date: string;
  time: string;
  splitType: SplitType;
  /** Participants picked by hand (used once the person list has been touched). */
  selected: string[];
  /** Per-member input as typed: exact amount, percent or share count. */
  weights: Record<string, string>;
  isFixed: boolean;
  stopId: string;
  notes: string;
}

export const SPLIT_OPTIONS: { value: SplitType; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact" },
  { value: "percent", label: "Percent" },
  { value: "shares", label: "Shares" },
];

/** Form values for editing `existing`, or sensible defaults for a new expense. */
export function initialValues(opts: {
  existing?: Expense;
  meId: string;
  trip: { currency: string; timezone: string; startDate: string; endDate: string };
  preset?: { stopId?: string; isFixed?: boolean };
}): ExpenseFormValues {
  const { existing, meId, trip, preset } = opts;
  if (existing) {
    const p = toZonedParts(existing.occurredAt, trip.timezone);
    const scale = 10 ** minorDigits(existing.currency);
    const weights: Record<string, string> = {};
    for (const s of existing.splits) weights[s.memberId] = existing.splitType === "exact" ? String(s.weight / scale) : String(s.weight);
    return {
      amount: String(existing.amount / scale),
      currency: existing.currency,
      fx: String(existing.fxRate),
      title: existing.title,
      category: existing.category,
      paidBy: existing.paidBy,
      date: p.date,
      time: p.time,
      splitType: existing.splitType,
      selected: existing.splits.map((s) => s.memberId),
      weights,
      isFixed: existing.isFixed,
      stopId: existing.stopId ?? "",
      notes: existing.notes,
    };
  }
  const now = toZonedParts(new Date().toISOString(), trip.timezone);
  const duringTrip = now.date >= trip.startDate && now.date <= trip.endDate;
  return {
    amount: "",
    currency: trip.currency,
    fx: "1",
    title: "",
    category: "food",
    paidBy: meId,
    // A booking made before the trip is dated to the first day so it lands inside the trip.
    date: duringTrip || !preset?.isFixed ? now.date : trip.startDate,
    time: now.time,
    splitType: "equal",
    selected: [],
    weights: {},
    isFixed: !!preset?.isFixed,
    stopId: preset?.stopId ?? "",
    notes: "",
  };
}

/** When a new expense sheet was opened, and the date and time fields it was opened with. */
export interface OpenedAt {
  at: string;
  date: string;
  time: string;
}

/** For a new expense, the exact instant the sheet opened, if its fields show today's date and time. */
export function openedAt(
  values: Pick<ExpenseFormValues, "date" | "time">,
  timezone: string,
  now = new Date().toISOString(),
): OpenedAt | null {
  const today = toZonedParts(now, timezone);
  return today.date === values.date && today.time === values.time ? { at: now, date: values.date, time: values.time } : null;
}

/**
 * The instant an expense happened. The time field only has minute precision, so a new expense
 * left at its default date and time uses the exact moment the sheet opened: someone who joined
 * earlier in that same minute is then still included.
 */
export function occurredInstant(values: Pick<ExpenseFormValues, "date" | "time">, timezone: string, opened: OpenedAt | null): string {
  if (opened && values.date === opened.date && values.time === opened.time) return opened.at;
  return zonedTime(values.date, values.time || "12:00", timezone);
}

/** Parse a positive amount, or null when empty or invalid. */
export function parseAmount(raw: string, currency: string): number | null {
  try {
    const v = toMinor(raw, currency);
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** The numeric weight for one member: minor units (exact), percent, or share count. NaN when invalid. */
export function parseWeight(splitType: SplitType, raw: string | undefined, currency: string): number {
  const empty = raw === undefined || raw.trim() === "";
  switch (splitType) {
    case "equal":
      return 1;
    case "shares":
      return empty ? 1 : Number(raw);
    case "percent":
      return empty ? 0 : Number(raw);
    case "exact":
      if (empty) return 0;
      try {
        return toMinor(raw, currency);
      } catch {
        return NaN;
      }
  }
}

/** Live per-person shares in the base currency, or the reason they cannot be computed yet. */
export function splitPreview(
  v: ExpenseFormValues,
  memberIds: string[],
  amountMinor: number | null,
  baseAmount: number | null,
): { shares: Map<string, number> | null; error: string | null } {
  if (memberIds.length === 0) return { shares: null, error: "Pick at least one person." };
  if (!amountMinor || !baseAmount) return { shares: null, error: null };
  try {
    const out = computeShares(
      v.splitType,
      amountMinor,
      baseAmount,
      memberIds.map((id) => ({ memberId: id, weight: parseWeight(v.splitType, v.weights[id], v.currency) })),
      v.currency,
    );
    return { shares: new Map(out.map((s) => [s.memberId, s.share])), error: null };
  } catch (e) {
    return { shares: null, error: e instanceof Error ? e.message.replace(/\s*\(minor units\)/, "") : "Check the split." };
  }
}

/** What is still unassigned for exact and percent splits (0 when it adds up), else null. */
export function remainingToAssign(
  v: ExpenseFormValues,
  memberIds: string[],
  amountMinor: number | null,
): { kind: "exact" | "percent"; left: number } | null {
  const sum = memberIds.reduce((a, id) => a + (parseWeight(v.splitType, v.weights[id], v.currency) || 0), 0);
  if (v.splitType === "exact" && amountMinor) return { kind: "exact", left: amountMinor - sum };
  if (v.splitType === "percent") return { kind: "percent", left: Math.round((100 - sum) * 100) / 100 };
  return null;
}

/** The stop the group was at when the expense happened (or the next one ahead), or "". */
export function stopAt(stops: Stop[], occurredAt: string): string {
  const t = Date.parse(occurredAt);
  const at = stops.find((s) => s.arriveAt && s.departAt && Date.parse(s.arriveAt) <= t && t <= Date.parse(s.departAt));
  const ahead = stops.find((s) => s.departAt && t <= Date.parse(s.departAt));
  return (at ?? ahead)?.id ?? "";
}
