import { describe, expect, it } from "vitest";
import { createTripSchema, expenseSchema, joinSchema, legSchema, paymentSchema, updateMemberSchema } from "@/lib/server/schemas";

const trip = { name: "Goa", origin: "Mumbai", destination: "Goa", startDate: "2026-01-01", endDate: "2026-01-05", creatorName: "Aman" };
const expense = {
  title: "Dinner",
  amount: 1000,
  category: "food",
  occurredAt: "2026-01-02T12:00:00Z",
  paidBy: "m_abcdefgh",
  splitType: "equal",
  splits: [{ memberId: "m_abcdefgh", weight: 1 }],
};

describe("request schemas", () => {
  it("fills trip defaults and normalises the currency", () => {
    const parsed = createTripSchema.parse({ ...trip, currency: " usd " });
    expect(parsed).toMatchObject({ currency: "USD", timezone: "Asia/Kolkata", mode: "car", description: "" });
  });

  it("trims names and rejects blank or overlong ones", () => {
    expect(createTripSchema.parse({ ...trip, name: "  Goa  " }).name).toBe("Goa");
    expect(createTripSchema.safeParse({ ...trip, name: "   " }).success).toBe(false);
    expect(createTripSchema.safeParse({ ...trip, name: "x".repeat(81) }).success).toBe(false);
  });

  it("rejects an end date before the start date, pointing at endDate", () => {
    const r = createTripSchema.safeParse({ ...trip, endDate: "2025-12-31" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["endDate"]);
  });

  it("rejects unknown time zones and malformed dates", () => {
    expect(createTripSchema.safeParse({ ...trip, timezone: "Mars/Olympus" }).success).toBe(false);
    expect(createTripSchema.safeParse({ ...trip, startDate: "2026-1-1" }).success).toBe(false);
  });

  it("accepts a valid expense and defaults optional fields", () => {
    expect(expenseSchema.parse(expense)).toMatchObject({ isFixed: false, notes: "" });
  });

  it.each([
    ["non-integer amount", { amount: 10.5 }],
    ["zero amount", { amount: 0 }],
    ["huge amount", { amount: 1e14 }],
    ["unknown category", { category: "misc" }],
    ["unknown split type", { splitType: "random" }],
    ["empty splits", { splits: [] }],
    ["negative weight", { splits: [{ memberId: "m_abcdefgh", weight: -1 }] }],
    ["unparseable date", { occurredAt: "not a date" }],
    ["blank title", { title: " " }],
  ])("rejects an expense with %s", (_label, override) => {
    expect(expenseSchema.safeParse({ ...expense, ...override }).success).toBe(false);
  });

  it("accepts either a name or a claim when joining", () => {
    expect(joinSchema.safeParse({ name: "Neha" }).success).toBe(true);
    expect(joinSchema.safeParse({ claimMemberId: "m_abcdefgh" }).success).toBe(true);
    expect(joinSchema.safeParse({}).success).toBe(false);
  });

  it("only allows known travel modes and roles", () => {
    expect(legSchema.safeParse({ fromStopId: "s_abcdefgh", toStopId: "s_ijklmnop", mode: "ferry" }).success).toBe(true);
    expect(legSchema.safeParse({ fromStopId: "s_abcdefgh", toStopId: "s_ijklmnop", mode: "rocket" }).success).toBe(false);
    expect(updateMemberSchema.safeParse({ role: "owner" }).success).toBe(false);
  });

  it("requires positive integer payments", () => {
    expect(paymentSchema.safeParse({ fromId: "m_abcdefgh", toId: "m_ijklmnop", amount: 100 }).success).toBe(true);
    expect(paymentSchema.safeParse({ fromId: "m_abcdefgh", toId: "m_ijklmnop", amount: 0 }).success).toBe(false);
    expect(paymentSchema.safeParse({ fromId: "m_abcdefgh", toId: "m_ijklmnop", amount: 1.5 }).success).toBe(false);
  });
});
