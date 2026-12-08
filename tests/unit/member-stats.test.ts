import { describe, expect, it } from "vitest";
import { categoryShares, expensesInvolving } from "@/components/trip/people/memberStats";
import { expense } from "./fixtures";

const hotel = expense("a", 900_000, ["a", "b", "c"], { category: "stay", occurredAt: "2026-01-01T12:00:00Z" });
const dinner = expense("b", 240_000, ["a", "b", "c"], { category: "food", occurredAt: "2026-01-02T12:00:00Z" });
const scooter = expense("c", 120_000, ["a", "b", "c", "d"], { category: "transport", occurredAt: "2026-01-04T12:00:00Z" });
const all = [hotel, dinner, scooter];

describe("categoryShares", () => {
  it("sums a member's shares per category, largest first", () => {
    expect(categoryShares(all, "a")).toEqual([
      { category: "stay", amount: 300_000 },
      { category: "food", amount: 80_000 },
      { category: "transport", amount: 30_000 },
    ]);
  });

  it("leaves out categories the member had no share in", () => {
    expect(categoryShares(all, "d")).toEqual([{ category: "transport", amount: 30_000 }]);
  });
});

describe("expensesInvolving", () => {
  it("lists expenses a member paid for or shares in, newest first", () => {
    const rows = expensesInvolving(all, "c");
    expect(rows.map((r) => r.expense.id)).toEqual([scooter.id, dinner.id, hotel.id]);
    expect(rows[0]).toMatchObject({ paid: true, share: 30_000 });
  });

  it("skips expenses from before a late joiner arrived", () => {
    expect(expensesInvolving(all, "d").map((r) => r.expense.id)).toEqual([scooter.id]);
  });

  it("includes an expense the member only paid for", () => {
    const gift = expense("d", 50_000, ["a"]);
    expect(expensesInvolving([gift], "d")).toEqual([{ expense: gift, share: 0, paid: true }]);
  });
});
