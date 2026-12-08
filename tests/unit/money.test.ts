import { describe, expect, it } from "vitest";
import { allocate } from "@/lib/money/allocate";
import { computeShares, MoneyError } from "@/lib/money/split";
import { isActiveAt, defaultParticipants } from "@/lib/money/eligibility";
import { computeBalances } from "@/lib/money/balances";
import { settle } from "@/lib/money/settle";
import { toMinor, convertMinor } from "@/lib/money/currency";
import type { Expense, Member, Payment } from "@/lib/types";

const member = (id: string, joinedAt = "2026-01-01T00:00:00Z", leftAt: string | null = null): Member => ({
  id,
  name: id,
  role: "member",
  claimed: true,
  joinedAt,
  leftAt,
  color: "#000",
  version: 1,
});

let seq = 0;
function expense(
  paidBy: string,
  amount: number,
  parts: string[],
  occurredAt = "2026-01-02T12:00:00Z",
  splitType: Expense["splitType"] = "equal",
  weights?: number[],
): Expense {
  const splits = computeShares(
    splitType,
    amount,
    amount,
    parts.map((p, i) => ({ memberId: p, weight: weights?.[i] ?? 1 })),
  );
  return {
    id: `e${++seq}`,
    title: "x",
    amount,
    currency: "INR",
    fxRate: 1,
    baseAmount: amount,
    category: "food",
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

const net = (bs: ReturnType<typeof computeBalances>) => Object.fromEntries(bs.map((b) => [b.memberId, b.net]));

describe("allocate / rounding", () => {
  it("always sums exactly to the total", () => {
    for (let total = 1; total < 2000; total += 37) {
      for (let n = 1; n <= 7; n++) {
        const parts = allocate(
          total,
          Array.from({ length: n }, () => BigInt(1)),
        );
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
      }
    }
  });
  it("splits 100.00 three ways as 33.34 / 33.33 / 33.33 deterministically", () => {
    expect(allocate(10000, [BigInt(1), BigInt(1), BigInt(1)])).toEqual([3334, 3333, 3333]);
  });
  it("handles weighted shares", () => {
    const r = computeShares("shares", 1000, 1000, [
      { memberId: "a", weight: 2 },
      { memberId: "b", weight: 1 },
    ]);
    expect(r.map((x) => x.share)).toEqual([667, 333]);
  });
  it("percent must total 100", () => {
    expect(() =>
      computeShares("percent", 1000, 1000, [
        { memberId: "a", weight: 50 },
        { memberId: "b", weight: 40 },
      ]),
    ).toThrow(MoneyError);
    const r = computeShares("percent", 1000, 1000, [
      { memberId: "a", weight: 33.33 },
      { memberId: "b", weight: 33.33 },
      { memberId: "c", weight: 33.34 },
    ]);
    expect(r.reduce((a, x) => a + x.share, 0)).toBe(1000);
  });
  it("exact amounts must match total and are kept as-is", () => {
    expect(() =>
      computeShares("exact", 1000, 1000, [
        { memberId: "a", weight: 500 },
        { memberId: "b", weight: 400 },
      ]),
    ).toThrow(MoneyError);
    const r = computeShares("exact", 1000, 1000, [
      { memberId: "a", weight: 700 },
      { memberId: "b", weight: 300 },
    ]);
    expect(r.map((x) => x.share)).toEqual([700, 300]);
  });
  it("foreign currency exact split still sums to the converted base amount", () => {
    const base = convertMinor(1001, "USD", "INR", 83.3333);
    const r = computeShares("exact", 1001, base, [
      { memberId: "a", weight: 333 },
      { memberId: "b", weight: 334 },
      { memberId: "c", weight: 334 },
    ]);
    expect(r.reduce((a, x) => a + x.share, 0)).toBe(base);
  });
  it("parses money strings without float error", () => {
    expect(toMinor("0.1", "INR") + toMinor("0.2", "INR")).toBe(30);
    expect(toMinor("1,234.565", "INR")).toBe(123457);
    expect(toMinor("500", "JPY")).toBe(500);
  });
});

describe("late joiners and early leavers", () => {
  const neha = member("neha", "2026-01-04T09:00:00Z");
  const karan = member("karan", "2026-01-01T00:00:00Z", "2026-01-05T00:00:00Z");
  it("person joining mid-trip is not active before joining", () => {
    expect(isActiveAt(neha, "2026-01-02T12:00:00Z")).toBe(false);
    expect(isActiveAt(neha, "2026-01-04T10:00:00Z")).toBe(true);
  });
  it("person leaving early is not active after leaving", () => {
    expect(isActiveAt(karan, "2026-01-04T23:59:00Z")).toBe(true);
    expect(isActiveAt(karan, "2026-01-05T00:00:00Z")).toBe(false);
  });
  it("default participants only include active people", () => {
    const ms = [member("a"), neha, karan];
    expect(defaultParticipants(ms, "2026-01-02T12:00:00Z").map((m) => m.id)).toEqual(["a", "karan"]);
    expect(defaultParticipants(ms, "2026-01-06T12:00:00Z").map((m) => m.id)).toEqual(["a", "neha"]);
  });
});

describe("balances", () => {
  it("payer's own share is not owed to themselves", () => {
    const ms = [member("a"), member("b")];
    const b = net(computeBalances(ms, [expense("a", 1000, ["a", "b"])], []));
    expect(b).toEqual({ a: 500, b: -500 });
  });
  it("expense split among some people only affects them", () => {
    const ms = [member("a"), member("b"), member("c")];
    const b = net(computeBalances(ms, [expense("a", 900, ["a", "b"])], []));
    expect(b.c).toBe(0);
  });
  it("balances always sum to zero and payments settle them", () => {
    const ms = [member("a"), member("b"), member("c")];
    const ex = [expense("a", 1000, ["a", "b", "c"]), expense("b", 333, ["a", "c"])];
    const bs = computeBalances(ms, ex, []);
    expect(bs.reduce((s, x) => s + x.net, 0)).toBe(0);
    const pays: Payment[] = settle(bs.map((x) => ({ id: x.memberId, net: x.net }))).map((t, i) => ({
      id: `p${i}`,
      fromId: t.from,
      toId: t.to,
      amount: t.amount,
      paidAt: "2026-01-03T00:00:00Z",
      note: "",
    }));
    expect(computeBalances(ms, ex, pays).every((x) => x.net === 0)).toBe(true);
  });
  it("as-of balances ignore later expenses", () => {
    const ms = [member("a"), member("b")];
    const ex = [expense("a", 1000, ["a", "b"], "2026-01-02T00:00:00Z"), expense("b", 4000, ["a", "b"], "2026-01-05T00:00:00Z")];
    expect(net(computeBalances(ms, ex, [], "2026-01-03T00:00:00Z"))).toEqual({ a: 500, b: -500 });
  });
});

describe("settlement", () => {
  it("circular debts A->B->C->A simplify to nothing", () => {
    const ms = [member("a"), member("b"), member("c")];
    const ex = [expense("b", 1000, ["a"]), expense("c", 1000, ["b"]), expense("a", 1000, ["c"])];
    const bs = computeBalances(ms, ex, []);
    expect(settle(bs.map((x) => ({ id: x.memberId, net: x.net })))).toEqual([]);
  });
  it("uses the minimum number of transfers (finds zero-sum subgroups)", () => {
    // greedy would need 4 transfers here; optimal is 3 (two independent pairs + ...)
    const t = settle([
      { id: "a", net: 500 },
      { id: "b", net: 300 },
      { id: "c", net: -300 },
      { id: "d", net: -500 },
    ]);
    expect(t.length).toBe(2);
    const t2 = settle([
      { id: "a", net: 600 },
      { id: "b", net: 400 },
      { id: "c", net: -100 },
      { id: "d", net: -300 },
      { id: "e", net: -600 },
    ]);
    expect(t2.length).toBe(3);
  });
  it("never needs more than n-1 transfers and conserves money", () => {
    for (let trial = 0; trial < 200; trial++) {
      const n = 2 + (trial % 9);
      const nets = Array.from({ length: n - 1 }, (_, i) => ((trial * 7919 + i * 104729) % 2001) - 1000);
      nets.push(-nets.reduce((a, b) => a + b, 0));
      const items = nets.map((v, i) => ({ id: `m${i}`, net: v }));
      const t = settle(items);
      expect(t.length).toBeLessThanOrEqual(items.filter((x) => x.net !== 0).length - 1 || 0);
      const after = new Map(items.map((x) => [x.id, x.net]));
      for (const tr of t) {
        after.set(tr.from, after.get(tr.from)! + tr.amount);
        after.set(tr.to, after.get(tr.to)! - tr.amount);
        expect(tr.amount).toBeGreaterThan(0);
      }
      expect([...after.values()].every((v) => v === 0)).toBe(true);
    }
  });
});

describe("sample Rajasthan scenario", () => {
  it("Neha is not charged for the hotel or the Day 2 dinner", () => {
    const aman = member("aman", "2026-01-01T00:00:00Z");
    const riya = member("riya", "2026-01-01T00:00:00Z");
    const karan = member("karan", "2026-01-01T00:00:00Z");
    const neha = member("neha", "2026-01-04T09:00:00Z");
    const ms = [aman, riya, karan, neha];
    const day = (d: number, h = 20) => `2026-01-0${d}T${String(h).padStart(2, "0")}:00:00Z`;
    const hotel = expense(
      "aman",
      900000,
      defaultParticipants(ms, day(1, 14)).map((m) => m.id),
      day(1, 14),
    );
    const dinner = expense(
      "riya",
      240000,
      defaultParticipants(ms, day(2)).map((m) => m.id),
      day(2),
    );
    const scooter = expense(
      "karan",
      120000,
      defaultParticipants(ms, day(4, 11)).map((m) => m.id),
      day(4, 11),
    );
    expect(hotel.splits.map((s) => s.memberId)).not.toContain("neha");
    expect(dinner.splits.map((s) => s.memberId)).not.toContain("neha");
    expect(scooter.splits.map((s) => s.memberId)).toContain("neha");
    const b = net(computeBalances(ms, [hotel, dinner, scooter], []));
    expect(b).toEqual({
      aman: 900000 - 300000 - 80000 - 30000,
      riya: 240000 - 300000 - 80000 - 30000,
      karan: 120000 - 300000 - 80000 - 30000,
      neha: -30000,
    });
    const t = settle(ms.map((m) => ({ id: m.id, net: b[m.id] })));
    expect(t.length).toBeLessThanOrEqual(3);
  });
});
