import { describe, expect, it } from "vitest";
import { createTripCtx } from "@/components/trip/ctx";
import { CATEGORY_META, MODE_META, describeNet, makeMoney } from "@/components/trip/meta";
import { CATEGORIES, TRAVEL_MODES } from "@/lib/types";

describe("describeNet", () => {
  const fmt = makeMoney("INR");
  it("puts a balance into words, never colour alone", () => {
    expect(describeNet(-124_050, fmt)).toEqual({ tone: "owe", text: "you owe ₹1,240.50" });
    expect(describeNet(86_000, fmt)).toEqual({ tone: "owed", text: "you are owed ₹860" });
    expect(describeNet(0, fmt)).toEqual({ tone: "square", text: "square" });
  });
});

describe("metadata tables", () => {
  it("label and icon every category and travel mode", () => {
    for (const c of CATEGORIES) expect(CATEGORY_META[c].label).toBeTruthy();
    for (const m of TRAVEL_MODES) expect(MODE_META[m].label).toBeTruthy();
  });
});

describe("createTripCtx", () => {
  const base = {
    trip: {
      id: "t",
      name: "T",
      description: "",
      startDate: "2026-01-01",
      endDate: "2026-01-02",
      currency: "INR",
      timezone: "Asia/Kolkata",
      joinCode: "X",
      status: "closed" as const,
      closedAt: null,
      budget: null,
      rev: 1,
      createdAt: "",
      isDemo: false,
    },
    members: [
      { id: "a", name: "Aman", role: "admin" as const, claimed: true, joinedAt: "", leftAt: null, color: "", version: 1 },
      { id: "b", name: "Riya", role: "member" as const, claimed: true, joinedAt: "", leftAt: null, color: "", version: 1 },
    ],
    stops: [],
    legs: [],
    expenses: [],
    payments: [],
    activity: [],
  };
  const actions = { mutate: async <T>() => ({}) as T, openExpense: () => {}, goTab: () => {} };

  it("is null until the viewer's membership is known", () => {
    expect(createTripCtx({ ...base, me: null }, actions)).toBeNull();
  });

  it("derives role, status, lookups and a money formatter", () => {
    const ctx = createTripCtx({ ...base, me: base.members[1] }, actions)!;
    expect(ctx.isAdmin).toBe(false);
    expect(ctx.closed).toBe(true);
    expect(ctx.member("a")?.name).toBe("Aman");
    expect(ctx.memberIndex("b")).toBe(1);
    expect(ctx.memberIndex("missing")).toBe(0);
    expect(ctx.money(12_345)).toBe("₹123.45");
  });
});
