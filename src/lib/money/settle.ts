/** One settle-up payment: `from` pays `to` `amount` base minor units. */
export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/** Above this many non-zero balances the exact bitmask search (2^n states) is too slow; use greedy. */
const EXACT_LIMIT = 18;

/** Greedy: repeatedly match the largest debtor with the largest creditor. At most n-1 transfers. */
function greedy(items: { id: string; net: number; order: number }[]): Transfer[] {
  const debtors = items.filter((x) => x.net < 0).map((x) => ({ ...x, left: -x.net }));
  const creditors = items.filter((x) => x.net > 0).map((x) => ({ ...x, left: x.net }));
  const out: Transfer[] = [];
  const pick = (arr: typeof debtors) => arr.filter((x) => x.left > 0).sort((a, b) => b.left - a.left || a.order - b.order)[0];
  for (;;) {
    const d = pick(debtors);
    const c = pick(creditors);
    if (!d || !c) break;
    const amt = Math.min(d.left, c.left);
    out.push({ from: d.id, to: c.id, amount: amt });
    d.left -= amt;
    c.left -= amt;
  }
  return out;
}

/**
 * Minimum-transaction settlement (debt simplification).
 * The minimum number of transfers equals n - k, where n is the number of people with a non-zero
 * balance and k is the largest number of disjoint groups whose balances each sum to zero.
 * For up to 18 people we find k exactly with a bitmask DP, then settle each group greedily
 * (a group of size s needs exactly s-1 transfers). Above that we fall back to greedy.
 * Circular debts (A->B->C->A) cancel out before this step because only net balances are used.
 */
export function settle(balances: { id: string; net: number }[]): Transfer[] {
  const items = balances.map((b, order) => ({ ...b, order })).filter((b) => b.net !== 0);
  const total = items.reduce((a, b) => a + b.net, 0);
  if (total !== 0) throw new Error(`Balances do not sum to zero (${total})`);
  const n = items.length;
  if (n === 0) return [];
  if (n > EXACT_LIMIT) return greedy(items);

  const out: Transfer[] = [];
  for (const g of zeroSumGroups(items.map((b) => b.net))) out.push(...greedy(g.map((i) => items[i])));
  // Stable, readable order: biggest transfers first.
  return out.sort((a, b) => b.amount - a.amount);
}

/**
 * Splits people (by index) into the largest number of disjoint groups whose balances each sum to
 * zero. dp[mask] is the most zero-sum groups the people in `mask` can be split into; it is built
 * by adding one person at a time, and the parent chain is walked back to recover the groups.
 */
function zeroSumGroups(nets: number[]): number[][] {
  const n = nets.length;
  const size = 1 << n;
  const sum = new Float64Array(size);
  const dp = new Int16Array(size);
  const parent = new Int8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + nets[low];
    const i = bestLast(mask, n, dp);
    dp[mask] = dp[mask ^ (1 << i)] + (sum[mask] === 0 ? 1 : 0);
    parent[mask] = i;
  }

  // Walk the parent chain; every zero-sum mask on it closes a group.
  const groups: number[][] = [];
  let mask = size - 1;
  let current: number[] = [];
  while (mask) {
    if (sum[mask] === 0 && current.length) {
      groups.push(current);
      current = [];
    }
    const i = parent[mask];
    current.push(i);
    mask ^= 1 << i;
  }
  if (current.length) groups.push(current);
  return groups;
}

/** The person in `mask` whose removal leaves the most zero-sum groups (lowest index on ties). */
function bestLast(mask: number, n: number, dp: Int16Array): number {
  let best = -1;
  let bestI = -1;
  for (let i = 0; i < n; i++) {
    if (!(mask & (1 << i))) continue;
    const v = dp[mask ^ (1 << i)];
    if (v > best) {
      best = v;
      bestI = i;
    }
  }
  return bestI;
}
