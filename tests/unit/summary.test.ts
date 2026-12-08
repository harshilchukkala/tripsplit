import { describe, expect, it } from "vitest";
import { dayNumber, localDay, summarize } from "@/lib/money/summary";
import type { Payment } from "@/lib/types";
import { applyTransfers, expense, member } from "./fixtures";

const TZ = "Asia/Kolkata";
const START = "2026-01-01";
const members = [member("a"), member("b"), member("c")];
const hotel = expense("a", 900, ["a", "b", "c"], { occurredAt: "2026-01-01T06:00:00Z", category: "stay" });
// 19:00 UTC on 1 Jan is 00:30 on 2 Jan in India, so this belongs to day 2.
const lateSnack = expense("b", 300, ["a", "b"], { occurredAt: "2026-01-01T19:00:00Z", category: "food" });
const cab = expense("c", 600, ["a", "b", "c"], { occurredAt: "2026-01-03T10:00:00Z", category: "transport" });
const expenses = [hotel, lateSnack, cab];

describe("localDay", () => {
  it("buckets instants by the trip's local calendar day across midnight", () => {
    expect(localDay("2026-01-01T18:29:59Z", TZ)).toBe("2026-01-01");
    expect(localDay("2026-01-01T18:30:00Z", TZ)).toBe("2026-01-02");
    expect(localDay("2026-01-01T18:30:00Z", "UTC")).toBe("2026-01-01");
  });

  it("falls back to the UTC date for an unknown time zone", () => {
    expect(localDay("2026-01-01T23:00:00Z", "Not/AZone")).toBe("2026-01-01");
  });
});

describe("dayNumber", () => {
  it("counts days from the trip start, starting at 1", () => {
    expect(dayNumber("2026-01-01", START)).toBe(1);
    expect(dayNumber("2026-01-03", START)).toBe(3);
    expect(dayNumber("2026-02-01", "2026-01-31")).toBe(2);
    expect(dayNumber("2027-01-01", "2026-12-31")).toBe(2);
  });

  it("returns 0 or less for days before the start", () => {
    expect(dayNumber("2025-12-31", START)).toBe(0);
    expect(dayNumber("2025-12-30", START)).toBe(-1);
  });
});

describe("summarize", () => {
  const s = summarize(members, expenses, [], START, TZ);

  it("totals every expense and counts them", () => {
    expect(s.total).toBe(1800);
    expect(s.expenseCount).toBe(3);
    expect(s.biggest?.id).toBe(hotel.id);
  });

  it("groups by category, biggest first, hiding empty categories", () => {
    expect(s.byCategory).toEqual([
      { category: "stay", amount: 900 },
      { category: "transport", amount: 600 },
      { category: "food", amount: 300 },
    ]);
  });

  it("groups by local day with day numbers and a running total", () => {
    expect(s.byDay).toEqual([
      { day: "2026-01-01", dayNo: 1, amount: 900, cumulative: 900 },
      { day: "2026-01-02", dayNo: 2, amount: 300, cumulative: 1200 },
      { day: "2026-01-03", dayNo: 3, amount: 600, cumulative: 1800 },
    ]);
  });

  it("reports paid vs consumed per person and nets that sum to zero", () => {
    expect(s.perPerson).toEqual([
      { memberId: "a", paid: 900, consumed: 650, net: 250, sent: 0, received: 0 },
      { memberId: "b", paid: 300, consumed: 650, net: -350, sent: 0, received: 0 },
      { memberId: "c", paid: 600, consumed: 500, net: 100, sent: 0, received: 0 },
    ]);
    expect(s.perPerson.reduce((sum, p) => sum + p.net, 0)).toBe(0);
  });

  it("produces a minimal settlement that clears every balance", () => {
    expect(s.settlement).toEqual([
      { from: "b", to: "a", amount: 250 },
      { from: "b", to: "c", amount: 100 },
    ]);
    const left = applyTransfers(
      s.perPerson.map((p) => ({ id: p.memberId, net: p.net })),
      s.settlement,
    );
    expect([...left.values()].every((v) => v === 0)).toBe(true);
  });

  it("accounts for recorded payments", () => {
    const paid: Payment[] = [{ id: "p1", fromId: "b", toId: "a", amount: 250, paidAt: "2026-01-04T00:00:00Z", note: "" }];
    const after = summarize(members, expenses, paid, START, TZ);
    expect(after.perPerson.find((p) => p.memberId === "b")).toMatchObject({ sent: 250, net: -100 });
    expect(after.perPerson.find((p) => p.memberId === "a")).toMatchObject({ received: 250, net: 0 });
    expect(after.settlement).toEqual([{ from: "b", to: "c", amount: 100 }]);
  });

  it("lists people in member order", () => {
    const reordered = summarize([members[2], members[0], members[1]], expenses, [], START, TZ);
    expect(reordered.perPerson.map((p) => p.memberId)).toEqual(["c", "a", "b"]);
  });

  it("handles a trip with no expenses", () => {
    const empty = summarize(members, [], [], START, TZ);
    expect(empty).toMatchObject({ total: 0, byCategory: [], byDay: [], settlement: [], expenseCount: 0, biggest: null });
  });
});
