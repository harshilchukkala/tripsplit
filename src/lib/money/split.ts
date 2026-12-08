import type { SplitType } from "../types";
import { allocate, weightToBig } from "./allocate";
import { formatMoney } from "./currency";

/** A split that cannot be computed; the message is written for the person entering the expense. */
export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

/** Percentages are compared in hundredths so 33.33 + 33.33 + 33.34 is exactly 100. */
const PERCENT_SCALE = 100;
const FULL_PERCENT = 100 * PERCENT_SCALE;

/** One participant as entered: who, and their weight (meaning depends on the split type). */
export interface SplitInput {
  memberId: string;
  weight: number;
}

/** The people who take part and the bigint weights `allocate` divides the base amount by. */
interface Weighting {
  list: SplitInput[];
  weights: bigint[];
}

/** People with a positive weight, weighted by it (zero-weight people take no part). */
function positive(entries: SplitInput[], toBig: (w: number) => bigint): Weighting {
  const list = entries.filter((e) => e.weight > 0);
  return { list, weights: list.map((e) => toBig(e.weight)) };
}

/** How each split type checks its weights and turns them into allocation weights. */
const WEIGHTINGS: Record<SplitType, (entries: SplitInput[], amount: number, currency?: string) => Weighting> = {
  equal(entries) {
    return { list: entries.map((e) => ({ ...e, weight: 1 })), weights: entries.map(() => BigInt(1)) };
  },
  exact(entries, amount, currency) {
    if (entries.some((e) => !Number.isInteger(e.weight) || e.weight < 0))
      throw new MoneyError("Exact amounts must be whole amounts of zero or more");
    const sum = entries.reduce((a, e) => a + e.weight, 0);
    if (sum !== amount) throw new MoneyError(exactMismatch(sum, amount, currency));
    return positive(entries, (w) => BigInt(w));
  },
  shares(entries) {
    if (entries.some((e) => !(e.weight >= 0))) throw new MoneyError("Shares must be zero or more");
    const w = positive(entries, weightToBig);
    if (w.list.length === 0) throw new MoneyError("At least one person needs a share");
    return w;
  },
  percent(entries) {
    if (entries.some((e) => !(e.weight >= 0))) throw new MoneyError("Percentages must be zero or more");
    const sum = entries.reduce((a, e) => a + Math.round(e.weight * PERCENT_SCALE), 0);
    if (sum !== FULL_PERCENT) throw new MoneyError(`Percentages add up to ${sum / PERCENT_SCALE}%, they must add up to 100%`);
    return positive(entries, weightToBig);
  },
};

/** Checks that do not depend on the split type: positive whole amounts and each person at most once. */
function assertSplittable(amount: number, baseAmount: number, entries: SplitInput[]) {
  if (!Number.isInteger(amount) || amount <= 0) throw new MoneyError("Amount must be greater than zero");
  if (!Number.isInteger(baseAmount) || baseAmount <= 0)
    throw new MoneyError("The amount in the trip currency must be greater than zero. Check the exchange rate.");
  if (new Set(entries.map((e) => e.memberId)).size !== entries.length) throw new MoneyError("A person appears twice in the split");
  if (entries.length === 0) throw new MoneyError("Pick at least one person to split with");
}

/**
 * Compute each participant's share of an expense in base-currency minor units.
 * - equal:   everyone weight 1
 * - exact:   weights are minor units of the expense currency and must sum to `amount`
 * - shares:  weights are relative shares (2 = double)
 * - percent: weights are percentages and must sum to 100
 * Shares always add up exactly to `baseAmount`.
 * `currency` (the expense currency) is only used to word error messages with real amounts.
 */
export function computeShares(
  splitType: SplitType,
  amount: number,
  baseAmount: number,
  entries: SplitInput[],
  currency?: string,
): { memberId: string; weight: number; share: number }[] {
  assertSplittable(amount, baseAmount, entries);
  const weighting = Object.hasOwn(WEIGHTINGS, splitType) ? WEIGHTINGS[splitType] : null;
  if (!weighting) throw new MoneyError("Pick how to split this expense");
  const { list, weights } = weighting(entries, amount, currency);
  const shares = allocate(baseAmount, weights);
  return list.map((e, i) => ({ memberId: e.memberId, weight: e.weight, share: shares[i] }));
}

/** User-facing message for exact amounts that do not match the expense total. */
function exactMismatch(sum: number, amount: number, currency?: string): string {
  if (currency) return `Exact amounts add up to ${formatMoney(sum, currency)} but the expense is ${formatMoney(amount, currency)}`;
  return `Exact amounts add up to ${sum < amount ? "less" : "more"} than the expense total`;
}
