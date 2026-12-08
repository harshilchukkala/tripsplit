import { describe, expect, it } from "vitest";
import { allocate } from "@/lib/money/allocate";
import { computeBalances } from "@/lib/money/balances";
import { defaultParticipants, inactiveReason, isActiveAt } from "@/lib/money/eligibility";
import { settle } from "@/lib/money/settle";
import { computeShares, MoneyError } from "@/lib/money/split";
import type { SplitType } from "@/lib/types";
import { applyTransfers, expense, member } from "./fixtures";

/** Deterministic pseudo-random integers (LCG) so property tests are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return (lo: number, hi: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return lo + (s % (hi - lo + 1));
  };
}

/** n balances that sum to zero. */
function randomNets(n: number, seed: number) {
  const next = rng(seed);
  const nets = Array.from({ length: n - 1 }, () => next(-50_000, 50_000));
  nets.push(-nets.reduce((a, b) => a + b, 0));
  return nets.map((net, i) => ({ id: `m${i}`, net }));
}

const allZero = (m: Map<string, number>) => [...m.values()].every((v) => v === 0);

describe("allocate", () => {
  it("keeps the sign of a negative total and still sums exactly", () => {
    const parts = allocate(-100, [BigInt(1), BigInt(1), BigInt(1)]);
    expect(parts).toEqual([-34, -33, -33]);
  });

  it("gives a zero-weight participant nothing", () => {
    expect(allocate(1000, [BigInt(0), BigInt(1)])).toEqual([0, 1000]);
  });

  it("rejects empty, negative and all-zero weights", () => {
    expect(() => allocate(100, [])).toThrow();
    expect(() => allocate(100, [BigInt(-1), BigInt(2)])).toThrow();
    expect(() => allocate(100, [BigInt(0), BigInt(0)])).toThrow();
  });
});

describe("computeShares errors", () => {
  const two = [
    { memberId: "a", weight: 1 },
    { memberId: "b", weight: 1 },
  ];

  it.each<[string, SplitType, number, number, { memberId: string; weight: number }[]]>([
    [
      "a duplicate member",
      "equal",
      1000,
      1000,
      [
        { memberId: "a", weight: 1 },
        { memberId: "a", weight: 1 },
      ],
    ],
    ["nobody in the split", "equal", 1000, 1000, []],
    ["a zero amount", "equal", 0, 0, two],
    ["a negative amount", "equal", -100, -100, two],
    ["a fractional amount", "equal", 10.5, 10, two],
    ["a zero converted amount", "equal", 100, 0, two],
    [
      "all-zero shares",
      "shares",
      1000,
      1000,
      [
        { memberId: "a", weight: 0 },
        { memberId: "b", weight: 0 },
      ],
    ],
    [
      "a negative share",
      "shares",
      1000,
      1000,
      [
        { memberId: "a", weight: -1 },
        { memberId: "b", weight: 2 },
      ],
    ],
    [
      "a NaN share",
      "shares",
      1000,
      1000,
      [
        { memberId: "a", weight: Number.NaN },
        { memberId: "b", weight: 2 },
      ],
    ],
    [
      "a negative exact amount",
      "exact",
      1000,
      1000,
      [
        { memberId: "a", weight: -500 },
        { memberId: "b", weight: 1500 },
      ],
    ],
    [
      "a fractional exact amount",
      "exact",
      1000,
      1000,
      [
        { memberId: "a", weight: 500.5 },
        { memberId: "b", weight: 499.5 },
      ],
    ],
    [
      "a negative percentage",
      "percent",
      1000,
      1000,
      [
        { memberId: "a", weight: -10 },
        { memberId: "b", weight: 110 },
      ],
    ],
    [
      "percentages over 100",
      "percent",
      1000,
      1000,
      [
        { memberId: "a", weight: 60 },
        { memberId: "b", weight: 60 },
      ],
    ],
  ])("rejects %s with a MoneyError", (_name, type, amount, base, entries) => {
    expect(() => computeShares(type, amount, base, entries)).toThrow(MoneyError);
  });

  it("rejects an unknown split type", () => {
    expect(() => computeShares("thirds" as SplitType, 900, 900, two)).toThrow(MoneyError);
  });

  it("drops zero-weight people from exact, shares and percent splits", () => {
    const zeroB = [
      { memberId: "a", weight: 1000 },
      { memberId: "b", weight: 0 },
    ];
    expect(computeShares("exact", 1000, 1000, zeroB).map((s) => s.memberId)).toEqual(["a"]);
    expect(
      computeShares("shares", 1000, 1000, [
        { memberId: "a", weight: 1 },
        { memberId: "b", weight: 0 },
      ]).map((s) => s.memberId),
    ).toEqual(["a"]);
    expect(
      computeShares("percent", 1000, 1000, [
        { memberId: "a", weight: 100 },
        { memberId: "b", weight: 0 },
      ]).map((s) => s.memberId),
    ).toEqual(["a"]);
  });

  it("ignores weights for equal splits", () => {
    const r = computeShares("equal", 1000, 1000, [
      { memberId: "a", weight: 7 },
      { memberId: "b", weight: 0 },
    ]);
    expect(r).toEqual([
      { memberId: "a", weight: 1, share: 500 },
      { memberId: "b", weight: 1, share: 500 },
    ]);
  });

  it("supports fractional shares", () => {
    const r = computeShares("shares", 1000, 1000, [
      { memberId: "a", weight: 1.5 },
      { memberId: "b", weight: 0.5 },
    ]);
    expect(r.map((s) => s.share)).toEqual([750, 250]);
  });

  it("always sums to the base amount for any split type", () => {
    const next = rng(42);
    for (let i = 0; i < 300; i++) {
      const n = next(1, 8);
      const amount = next(1, 1_000_000);
      const ids = Array.from({ length: n }, (_, k) => `m${k}`);
      const shares = computeShares(
        "shares",
        amount,
        amount,
        ids.map((memberId) => ({ memberId, weight: next(1, 5) })),
      );
      expect(shares.reduce((a, s) => a + s.share, 0)).toBe(amount);
      const equal = computeShares(
        "equal",
        amount,
        amount,
        ids.map((memberId) => ({ memberId, weight: 1 })),
      );
      expect(equal.reduce((a, s) => a + s.share, 0)).toBe(amount);
    }
  });
});

describe("eligibility boundaries", () => {
  const joined = "2026-01-04T09:00:00.000Z";
  const left = "2026-01-06T18:00:00.000Z";
  const m = { ...member("neha", joined, left), name: "Neha" };

  it("is active from the exact join instant", () => {
    expect(isActiveAt(m, "2026-01-04T08:59:59.999Z")).toBe(false);
    expect(isActiveAt(m, joined)).toBe(true);
  });

  it("is inactive from the exact leave instant", () => {
    expect(isActiveAt(m, "2026-01-06T17:59:59.999Z")).toBe(true);
    expect(isActiveAt(m, left)).toBe(false);
  });

  it("explains why someone is not included", () => {
    expect(inactiveReason(m, "2026-01-03T00:00:00Z")).toBe("Neha joined after this expense");
    expect(inactiveReason(m, "2026-01-07T00:00:00Z")).toBe("Neha had left before this expense");
    expect(inactiveReason(m, "2026-01-05T00:00:00Z")).toBeNull();
  });

  it("compares instants, not strings, across time zone offsets", () => {
    // 14:30+05:30 is 09:00Z, exactly the join instant.
    expect(isActiveAt(m, "2026-01-04T14:30:00+05:30")).toBe(true);
    expect(isActiveAt(m, "2026-01-04T14:29:00+05:30")).toBe(false);
  });

  it("keeps member order in default participants", () => {
    const ms = [member("z"), m, member("a")];
    expect(defaultParticipants(ms, "2026-01-05T00:00:00Z").map((x) => x.id)).toEqual(["z", "neha", "a"]);
  });
});

describe("settle properties", () => {
  it("is deterministic for the same input", () => {
    const nets = randomNets(9, 7);
    expect(settle(nets)).toEqual(settle(nets));
    expect(settle(nets.map((x) => ({ ...x })))).toEqual(settle(nets));
  });

  it("throws when balances do not sum to zero", () => {
    expect(() =>
      settle([
        { id: "a", net: 100 },
        { id: "b", net: -99 },
      ]),
    ).toThrow();
  });

  it("ignores people who are already settled", () => {
    const t = settle([
      { id: "a", net: 0 },
      { id: "b", net: 500 },
      { id: "c", net: -500 },
      { id: "d", net: 0 },
    ]);
    expect(t).toEqual([{ from: "c", to: "b", amount: 500 }]);
  });

  it("pays a single creditor from every debtor in n-1 transfers", () => {
    const debtors = Array.from({ length: 10 }, (_, i) => ({ id: `d${i}`, net: -(i + 1) * 100 }));
    const creditor = { id: "c", net: debtors.reduce((a, d) => a - d.net, 0) };
    const items = [creditor, ...debtors];
    const t = settle(items);
    expect(t).toHaveLength(10);
    expect(t.every((x) => x.to === "c")).toBe(true);
    expect(new Set(t.map((x) => x.from)).size).toBe(10);
    expect(allZero(applyTransfers(items, t))).toBe(true);
  });

  it("falls back to greedy for groups larger than 18 and still conserves money", () => {
    for (const seed of [1, 2, 3]) {
      const items = randomNets(25, seed);
      const t = settle(items);
      const nonZero = items.filter((x) => x.net !== 0).length;
      expect(t.length).toBeLessThanOrEqual(nonZero - 1);
      expect(t.every((x) => x.amount > 0 && Number.isInteger(x.amount) && x.from !== x.to)).toBe(true);
      expect(allZero(applyTransfers(items, t))).toBe(true);
    }
  });

  it("finds zero-sum pairs inside a larger group", () => {
    // Three independent pairs: optimal is 3 transfers.
    const items = [
      { id: "a", net: 700 },
      { id: "b", net: -700 },
      { id: "c", net: 250 },
      { id: "d", net: -250 },
      { id: "e", net: 1300 },
      { id: "f", net: -1300 },
    ];
    expect(settle(items)).toHaveLength(3);
  });

  it("orders transfers from largest to smallest", () => {
    const t = settle(randomNets(12, 99));
    for (let i = 1; i < t.length; i++) expect(t[i - 1].amount).toBeGreaterThanOrEqual(t[i].amount);
  });
});

describe("balances with late joiners and early leavers", () => {
  it("does not charge someone who joined after the expense or left before it", () => {
    const ms = [member("a"), member("late", "2026-01-05T00:00:00Z"), member("early", "2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z")];
    const when = "2026-01-03T12:00:00Z";
    const ids = defaultParticipants(ms, when).map((m) => m.id);
    expect(ids).toEqual(["a"]);
    const nets = computeBalances(ms, [expense("a", 900, ids, { occurredAt: when })], []);
    expect(nets.map((b) => b.net)).toEqual([0, 0, 0]);
  });
});
