import { describe, expect, it } from "vitest";
import { expensesCsv } from "@/components/trip/expenses/csv";
import type { TripState } from "@/lib/types";
import { expense, member } from "./fixtures";

function state(title: string): TripState {
  const e = { ...expense("a", 100_000, ["a", "b", "c"]), title };
  return {
    trip: {
      id: "t",
      name: "Trip",
      description: "",
      startDate: "2026-01-01",
      endDate: "2026-01-05",
      currency: "INR",
      timezone: "Asia/Kolkata",
      joinCode: "ABC123",
      status: "active",
      closedAt: null,
      budget: null,
      rev: 1,
      createdAt: "2026-01-01T00:00:00Z",
      isDemo: false,
    },
    members: [member("a"), member("b"), member("c")],
    stops: [],
    legs: [],
    expenses: [e],
    payments: [],
    activity: [],
    me: null,
  };
}

const parse = (csv: string) => csv.split("\n").map((line) => line.slice(1, -1).split('","'));

describe("expensesCsv", () => {
  it("writes a header and one row per expense with every member's share", () => {
    const [header, row] = parse(expensesCsv(state("Dinner")));
    expect(header.slice(0, 3)).toEqual(["Date", "Day", "Title"]);
    expect(header.slice(-3)).toEqual(["a share", "b share", "c share"]);
    expect(row[2]).toBe("Dinner");
    // ₹1,000 split three ways: shares add up exactly.
    expect(
      row
        .slice(-3)
        .map(Number)
        .reduce((x, y) => x + y, 0),
    ).toBeCloseTo(1000, 2);
  });

  it("neutralises spreadsheet formulas in user text", () => {
    for (const evil of ['=HYPERLINK("x")', "+1", "-1", "@SUM(A1)"]) {
      const [, row] = parse(expensesCsv(state(evil)));
      expect(row[2].startsWith("'")).toBe(true);
    }
  });

  it("escapes quotes", () => {
    const csv = expensesCsv(state('The "best" thali'));
    expect(csv).toContain('"The ""best"" thali"');
  });
});
