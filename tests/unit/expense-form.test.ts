import { describe, expect, it } from "vitest";
import {
  initialValues,
  occurredInstant,
  openedAt,
  parseAmount,
  parseWeight,
  remainingToAssign,
  splitPreview,
  stopAt,
  type ExpenseFormValues,
} from "@/components/trip/expenses/formModel";
import type { Stop } from "@/lib/types";
import { expense } from "./fixtures";

const trip = { currency: "INR", timezone: "Asia/Kolkata", startDate: "2026-01-01", endDate: "2026-01-06" };

function values(patch: Partial<ExpenseFormValues> = {}): ExpenseFormValues {
  return { ...initialValues({ meId: "a", trip }), ...patch };
}

describe("initialValues", () => {
  it("defaults to an equal food split paid by me in the trip currency", () => {
    const v = initialValues({ meId: "a", trip });
    expect(v).toMatchObject({ amount: "", currency: "INR", fx: "1", category: "food", paidBy: "a", splitType: "equal", isFixed: false });
  });

  it("dates a fixed cost booked before the trip to the first day", () => {
    const v = initialValues({ meId: "a", trip, preset: { isFixed: true, stopId: "s1" } });
    expect(v.date).toBe(trip.startDate);
    expect(v.isFixed).toBe(true);
    expect(v.stopId).toBe("s1");
  });

  it("round-trips an existing exact expense back into editable text", () => {
    const e = expense("a", 100_050, ["a", "b"], { splitType: "exact", weights: [60_025, 40_025], occurredAt: "2026-01-02T06:30:00Z" });
    const v = initialValues({ existing: e, meId: "b", trip });
    expect(v.amount).toBe("1000.5");
    expect(v.weights).toEqual({ a: "600.25", b: "400.25" });
    expect(v.paidBy).toBe("a");
    expect(v.date).toBe("2026-01-02");
    expect(v.time).toBe("12:00"); // 06:30 UTC is 12:00 in India
    expect(v.selected).toEqual(["a", "b"]);
  });
});

describe("parseAmount", () => {
  it("turns typed rupees into paise", () => {
    expect(parseAmount("1,240.50", "INR")).toBe(124_050);
    expect(parseAmount("10", "INR")).toBe(1_000);
  });

  it("rejects empty, zero, negative and garbage input", () => {
    for (const raw of ["", "0", "-5", "abc"]) expect(parseAmount(raw, "INR")).toBeNull();
  });

  it("respects currencies without minor units", () => {
    expect(parseAmount("1500", "JPY")).toBe(1500);
  });
});

describe("parseWeight", () => {
  it("is 1 for equal splits and defaults blank shares to 1 and blank percent or exact to 0", () => {
    expect(parseWeight("equal", "7", "INR")).toBe(1);
    expect(parseWeight("shares", "", "INR")).toBe(1);
    expect(parseWeight("percent", undefined, "INR")).toBe(0);
    expect(parseWeight("exact", " ", "INR")).toBe(0);
  });

  it("parses exact amounts to minor units and flags invalid ones as NaN", () => {
    expect(parseWeight("exact", "333.33", "INR")).toBe(33_333);
    expect(parseWeight("exact", "abc", "INR")).toBeNaN();
    expect(parseWeight("shares", "2", "INR")).toBe(2);
  });
});

describe("splitPreview", () => {
  it("splits equally with shares that add up exactly", () => {
    const { shares, error } = splitPreview(values(), ["a", "b", "c"], 10_000, 10_000);
    expect(error).toBeNull();
    expect([...shares!.values()]).toEqual([3_334, 3_333, 3_333]);
  });

  it("asks for at least one person", () => {
    expect(splitPreview(values(), [], 10_000, 10_000).error).toMatch(/at least one person/i);
  });

  it("stays quiet until there is an amount", () => {
    expect(splitPreview(values(), ["a"], null, null)).toEqual({ shares: null, error: null });
  });

  it("explains an exact split that does not add up", () => {
    const v = values({ splitType: "exact", weights: { a: "300", b: "600" } });
    expect(splitPreview(v, ["a", "b"], 100_000, 100_000).error).toMatch(/add up/i);
  });

  it("converts a foreign-currency expense into base-currency shares", () => {
    const v = values({ currency: "USD", splitType: "shares", weights: { a: "2", b: "1" } });
    const { shares } = splitPreview(v, ["a", "b"], 3_000, 250_000);
    expect(shares!.get("a")! + shares!.get("b")!).toBe(250_000);
    expect(shares!.get("a")).toBeGreaterThan(shares!.get("b")!);
  });
});

describe("remainingToAssign", () => {
  it("reports what is left of an exact split", () => {
    const v = values({ splitType: "exact", weights: { a: "250" } });
    expect(remainingToAssign(v, ["a", "b"], 100_000)).toEqual({ kind: "exact", left: 75_000 });
  });

  it("reports what is left of 100% for a percent split, without float noise", () => {
    const v = values({ splitType: "percent", weights: { a: "33.3", b: "33.3" } });
    expect(remainingToAssign(v, ["a", "b"], 100_000)).toEqual({ kind: "percent", left: 33.4 });
  });

  it("is null for equal and shares splits", () => {
    expect(remainingToAssign(values(), ["a"], 100)).toBeNull();
    expect(remainingToAssign(values({ splitType: "shares" }), ["a"], 100)).toBeNull();
  });
});

describe("stopAt", () => {
  const stop = (id: string, arriveAt: string | null, departAt: string | null): Stop => ({
    id,
    name: id,
    position: 0,
    lat: null,
    lng: null,
    arriveAt,
    departAt,
    stayMinutes: null,
    notes: "",
    version: 1,
  });
  const stops = [
    stop("delhi", null, "2026-01-01T06:00:00Z"),
    stop("jaipur", "2026-01-01T10:00:00Z", "2026-01-03T04:00:00Z"),
    stop("udaipur", "2026-01-03T12:00:00Z", null),
  ];

  it("picks the stop the group was at", () => {
    expect(stopAt(stops, "2026-01-02T12:00:00Z")).toBe("jaipur");
  });

  it("falls back to the next stop ahead while travelling", () => {
    expect(stopAt(stops, "2026-01-01T08:00:00Z")).toBe("jaipur");
  });

  it("is empty when no stop fits", () => {
    expect(stopAt(stops, "2026-02-01T00:00:00Z")).toBe("");
  });
});

describe("occurredInstant", () => {
  const tz = "Asia/Kolkata";
  const now = "2026-12-08T10:33:41.250Z"; // 16:03 in India

  it("uses the exact moment the sheet opened while the default date and time are kept", () => {
    const opened = openedAt({ date: "2026-12-08", time: "16:03" }, tz, now);
    expect(opened).toEqual({ at: now, date: "2026-12-08", time: "16:03" });
    expect(occurredInstant({ date: "2026-12-08", time: "16:03" }, tz, opened)).toBe(now);
  });

  it("uses the typed minute once the date or time is changed", () => {
    const opened = openedAt({ date: "2026-12-08", time: "16:03" }, tz, now);
    expect(occurredInstant({ date: "2026-12-08", time: "15:00" }, tz, opened)).toBe("2026-12-08T09:30:00.000Z");
  });

  it("does not treat a back-dated default (a booking on the first day) as now", () => {
    expect(openedAt({ date: "2026-12-01", time: "16:03" }, tz, now)).toBeNull();
    expect(occurredInstant({ date: "2026-12-01", time: "16:03" }, tz, null)).toBe("2026-12-01T10:33:00.000Z");
  });
});
