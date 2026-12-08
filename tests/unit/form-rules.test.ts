import { describe, expect, it } from "vitest";
import { expenseBody, initialValues, participantRows, validateExpense } from "@/components/trip/expenses/formModel";
import { splitWith } from "@/components/trip/expenses/ExpenseRow";
import { departAfterStay, stayBetween, stayHint, stopBody, stopFormValues, validateStop } from "@/components/trip/route/stopForm";
import { emptyTripForm, parseBudget, validateTripForm } from "@/components/new-trip/tripForm";
import { describeNet, netTone } from "@/components/trip/meta";
import { applyPatch } from "@/lib/server/patch";
import { describeTripChange } from "@/lib/server/trips";
import type { Stop } from "@/lib/types";
import { expense, member } from "./fixtures";

const tz = "Asia/Kolkata";
const trip = { currency: "INR", timezone: tz, startDate: "2026-01-01", endDate: "2026-01-06" };

describe("expense form rules", () => {
  const aman = member("aman");
  const neha = member("neha", "2026-01-03T00:00:00Z");

  it("greys out a late joiner and locks them for members, but not for admins or people already on it", () => {
    const at = "2026-01-02T12:00:00Z";
    const asMember = participantRows({ members: [aman, neha], selected: ["aman"], occurredAt: at, isAdmin: false, shares: null });
    expect(asMember[1]).toMatchObject({ included: false, locked: true });
    expect(asMember[1].reason).toBeTruthy();
    const asAdmin = participantRows({ members: [aman, neha], selected: ["aman"], occurredAt: at, isAdmin: true, shares: null });
    expect(asAdmin[1].locked).toBe(false);
    const existing = expense("aman", 1000, ["aman"]);
    existing.splits.push({ memberId: "neha", weight: 1, share: 0 });
    const keep = participantRows({
      members: [aman, neha],
      selected: ["aman", "neha"],
      occurredAt: at,
      isAdmin: false,
      existing,
      shares: null,
    });
    expect(keep[1].locked).toBe(false);
  });

  it("puts live shares on the rows", () => {
    const rows = participantRows({
      members: [aman],
      selected: ["aman"],
      occurredAt: "2026-01-04T00:00:00Z",
      isAdmin: false,
      shares: new Map([["aman", 500]]),
    });
    expect(rows[0].share).toBe(500);
  });

  it("lists every blocking problem against its field", () => {
    const errors = validateExpense({ title: " ", amountMinor: null, fxRate: 0, splitError: null, rows: [], isAdmin: false, isNew: true });
    expect(Object.keys(errors).sort()).toEqual(["amount", "fx", "title"]);
  });

  it("refuses a new expense that includes someone who was not on the trip, unless an admin adds it", () => {
    const rows = participantRows({
      members: [aman, neha],
      selected: ["aman", "neha"],
      occurredAt: "2026-01-02T12:00:00Z",
      isAdmin: false,
      shares: null,
    });
    const base = { title: "Dinner", amountMinor: 1000, fxRate: 1, splitError: null, rows };
    expect(validateExpense({ ...base, isAdmin: false, isNew: true }).split).toMatch(/neha was not on the trip/);
    expect(validateExpense({ ...base, isAdmin: true, isNew: true })).toEqual({});
    expect(validateExpense({ ...base, isAdmin: false, isNew: false })).toEqual({});
  });

  it("prefers the split calculator's own message", () => {
    expect(
      validateExpense({
        title: "x",
        amountMinor: 1,
        fxRate: 1,
        splitError: "Percentages add up to 90%",
        rows: [],
        isAdmin: true,
        isNew: true,
      }).split,
    ).toBe("Percentages add up to 90%");
  });

  it("builds the request body with trimmed title, parsed weights and no empty stop", () => {
    const values = {
      ...initialValues({ meId: "aman", trip }),
      title: "  Cab ",
      splitType: "exact" as const,
      weights: { aman: "300", neha: "200.5" },
    };
    const body = expenseBody({
      values,
      amountMinor: 50050,
      fxRate: 1,
      occurredAt: "2026-01-02T10:00:00Z",
      stopId: "",
      participantIds: ["aman", "neha"],
      version: 3,
    });
    expect(body).toMatchObject({ title: "Cab", amount: 50050, stopId: null, version: 3 });
    expect(body.splits).toEqual([
      { memberId: "aman", weight: 30000 },
      { memberId: "neha", weight: 20050 },
    ]);
  });

  it("describes who an expense is split with", () => {
    const name = (id: string) => ({ riya: "Riya" })[id];
    expect(splitWith(expense("a", 900, ["a", "b", "c"]), 3, "a", name)).toBe("everyone");
    expect(splitWith(expense("a", 900, ["a", "b"]), 3, "a", name)).toBe("2 people");
    expect(splitWith(expense("a", 900, ["a"]), 3, "a", name)).toBe("you");
    expect(splitWith(expense("a", 900, ["riya"]), 3, "a", name)).toBe("Riya");
    expect(splitWith(expense("a", 900, ["ghost"]), 3, "a", name)).toBe("1 person");
  });
});

describe("stop form rules", () => {
  const stop: Stop = {
    id: "s1",
    name: "Jaipur",
    lat: 26.9,
    lng: 75.8,
    position: 1,
    arriveAt: "2026-01-02T05:00:00Z",
    departAt: "2026-01-04T05:00:00Z",
    stayMinutes: 2880,
    notes: "Hotel near Hawa Mahal",
    version: 1,
  } as Stop;

  it("starts from the stop's values in the trip's time zone", () => {
    expect(stopFormValues(stop, tz)).toEqual({
      name: "Jaipur",
      arrive: "2026-01-02T10:30",
      depart: "2026-01-04T10:30",
      stayHours: "48",
      notes: "Hotel near Hawa Mahal",
    });
    expect(stopFormValues(null, tz)).toEqual({ name: "", arrive: "", depart: "", stayHours: "", notes: "" });
  });

  it("keeps arrival, departure and length of stay consistent", () => {
    expect(departAfterStay("2026-01-02T10:30", "36", tz)).toBe("2026-01-03T22:30");
    expect(departAfterStay("", "36", tz)).toBeNull();
    expect(departAfterStay("2026-01-02T10:30", "0", tz)).toBeNull();
    expect(stayBetween("2026-01-02T10:30", "2026-01-03T00:00", tz)).toBe("13.5");
    expect(stayBetween("2026-01-02T10:30", "2026-01-01T00:00", tz)).toBeNull();
  });

  it("explains long stays in days", () => {
    expect(stayHint("60")).toBe("About 2.5 days.");
    expect(stayHint("5")).toMatch(/Fills in departure/);
  });

  it("validates name, order of times and the stay", () => {
    expect(validateStop({ name: "", arrive: "2026-01-02T10:00", depart: "2026-01-01T10:00", stayHours: "abc", notes: "" }, tz)).toEqual({
      name: expect.any(String),
      depart: "Departure is before arrival.",
      stay: expect.any(String),
    });
    expect(validateStop(stopFormValues(stop, tz), tz)).toEqual({});
  });

  it("builds the body in UTC with the stay in minutes", () => {
    expect(stopBody({ name: " Pushkar ", arrive: "2026-01-02T10:30", depart: "", stayHours: "1.5", notes: "" }, tz)).toEqual({
      name: "Pushkar",
      arriveAt: "2026-01-02T05:00:00.000Z",
      departAt: null,
      stayMinutes: 90,
      notes: "",
    });
  });
});

describe("new trip form rules", () => {
  it("defaults to a short trip from today in rupees", () => {
    expect(emptyTripForm("2026-12-08")).toMatchObject({ startDate: "2026-12-08", endDate: "2026-12-11", currency: "INR" });
  });

  it("treats the budget as optional but never zero or negative", () => {
    expect(parseBudget("", "INR")).toBeNull();
    expect(parseBudget("50,000", "INR")).toBe(5_000_000);
    expect(parseBudget("0", "INR")).toBeNaN();
    expect(parseBudget("abc", "INR")).toBeNaN();
  });

  it("flags every missing field and a backwards date range", () => {
    const f = { ...emptyTripForm("2026-12-08"), endDate: "2026-12-01", budget: "-5" };
    expect(Object.keys(validateTripForm(f)).sort()).toEqual(["budget", "creatorName", "destination", "endDate", "name", "origin"]);
  });
});

describe("balances in words", () => {
  it("never relies on colour alone", () => {
    const fmt = (n: number) => `₹${n / 100}`;
    expect(netTone(-1)).toBe("owe");
    expect(netTone(0)).toBe("square");
    expect(describeNet(-12050, fmt)).toEqual({ tone: "owe", text: "you owe ₹120.5" });
    expect(describeNet(500, fmt)).toEqual({ tone: "owed", text: "you are owed ₹5" });
  });
});

describe("server helpers", () => {
  it("applies a PATCH: missing keys are kept, null clears", () => {
    expect(applyPatch({ a: 1, b: "x" as string | null, c: true }, { a: undefined, b: null })).toEqual({ a: 1, b: null, c: true });
  });

  it("words trip status changes for the activity log", () => {
    expect(describeTripChange("active", "closed")).toBe("closed the trip and generated the settlement");
    expect(describeTripChange("closed", "active")).toBe("reopened the trip");
    expect(describeTripChange("active", undefined)).toBe("updated trip settings");
  });
});
