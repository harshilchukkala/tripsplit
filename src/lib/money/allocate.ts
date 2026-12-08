/**
 * Largest-remainder allocation of an integer total across integer weights.
 * The returned parts are integers that always sum to exactly `total`.
 * Ties (equal remainders) go to the earlier index, so the result is deterministic.
 */
export function allocate(total: number, weights: bigint[]): number[] {
  if (weights.length === 0) throw new Error("Nobody to split between");
  if (weights.some((w) => w < BigInt(0))) throw new Error("Weights must be positive");
  const W = weights.reduce((a, b) => a + b, BigInt(0));
  if (W === BigInt(0)) throw new Error("Weights must add up to more than zero");
  const T = BigInt(total);
  const sign = T < BigInt(0) ? BigInt(-1) : BigInt(1);
  const absT = T * sign;
  const base = weights.map((w) => (absT * w) / W);
  const rems = weights.map((w, i) => ({ i, r: (absT * w) % W }));
  let left = absT - base.reduce((a, b) => a + b, BigInt(0));
  rems.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (const { i } of rems) {
    if (left <= BigInt(0)) break;
    base[i] += BigInt(1);
    left -= BigInt(1);
  }
  return base.map((v) => Number(v * sign));
}

/** Implied decimal places in a scaled weight (4 decimals). */
const WEIGHT_SCALE = 10_000;

/** Scale a decimal weight (e.g. 33.33 percent or 1.5 shares) to an integer bigint with 4 implied decimals. */
export function weightToBig(w: number): bigint {
  return BigInt(Math.round(w * WEIGHT_SCALE));
}
