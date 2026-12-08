import type { SplitType } from "../types";
import { allocate, weightToBig } from "./allocate";

export class MoneyError extends Error {}

export interface SplitInput {
  memberId: string;
  weight: number;
}

/**
 * Compute each participant's share of an expense in base-currency minor units.
 * - equal:   everyone weight 1
 * - exact:   weights are minor units of the expense currency and must sum to `amount`
 * - shares:  weights are relative shares (2 = double)
 * - percent: weights are percentages and must sum to 100
 * Shares always add up exactly to `baseAmount`.
 */
export function computeShares(
  splitType: SplitType,
  amount: number,
  baseAmount: number,
  entries: SplitInput[],
): { memberId: string; weight: number; share: number }[] {
  if (!Number.isInteger(amount) || amount <= 0) throw new MoneyError("Amount must be greater than zero");
  if (!Number.isInteger(baseAmount) || baseAmount <= 0) throw new MoneyError("Converted amount must be greater than zero");
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.memberId)) throw new MoneyError("A person appears twice in the split");
    seen.add(e.memberId);
  }
  if (entries.length === 0) throw new MoneyError("Pick at least one person to split with");

  let list = entries;
  let weights: bigint[];
  switch (splitType) {
    case "equal":
      list = entries.map((e) => ({ ...e, weight: 1 }));
      weights = list.map(() => BigInt(1));
      break;
    case "exact": {
      if (entries.some((e) => !Number.isInteger(e.weight) || e.weight < 0)) throw new MoneyError("Exact amounts must be valid non-negative amounts");
      const sum = entries.reduce((a, e) => a + e.weight, 0);
      if (sum !== amount) throw new MoneyError(`Exact amounts add up to ${sum} but the expense is ${amount} (minor units)`);
      list = entries.filter((e) => e.weight > 0);
      weights = list.map((e) => BigInt(e.weight));
      break;
    }
    case "shares": {
      if (entries.some((e) => !(e.weight >= 0))) throw new MoneyError("Shares must be zero or more");
      list = entries.filter((e) => e.weight > 0);
      if (list.length === 0) throw new MoneyError("At least one person needs a share");
      weights = list.map((e) => weightToBig(e.weight));
      break;
    }
    case "percent": {
      if (entries.some((e) => !(e.weight >= 0))) throw new MoneyError("Percentages must be zero or more");
      const sum = entries.reduce((a, e) => a + Math.round(e.weight * 100), 0);
      if (sum !== 10000) throw new MoneyError(`Percentages add up to ${sum / 100}%, they must add up to 100%`);
      list = entries.filter((e) => e.weight > 0);
      weights = list.map((e) => weightToBig(e.weight));
      break;
    }
    default:
      throw new MoneyError("Unknown split type");
  }
  const shares = allocate(baseAmount, weights);
  return list.map((e, i) => ({ memberId: e.memberId, weight: e.weight, share: shares[i] }));
}
