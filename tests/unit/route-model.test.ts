import { describe, expect, it } from "vitest";
import { buildLegs, fmtEstimate, fmtKm, routeTotals } from "@/components/trip/route/model";
import type { Stop } from "@/lib/types";

const stop = (id: string, lat: number | null, lng: number | null): Stop => ({
  id,
  name: id,
  position: 0,
  lat,
  lng,
  arriveAt: null,
  departAt: null,
  stayMinutes: null,
  notes: "",
  version: 1,
});
const delhi = stop("delhi", 28.61, 77.21);
const jaipur = stop("jaipur", 26.91, 75.79);
const somewhere = stop("somewhere", null, null);

describe("buildLegs", () => {
  it("pairs consecutive stops with their chosen mode and defaults to car", () => {
    const legs = buildLegs([delhi, jaipur, somewhere], [{ fromStopId: "delhi", toStopId: "jaipur", mode: "train", notes: "" }]);
    expect(legs.map((l) => [l.from.id, l.to.id, l.mode])).toEqual([
      ["delhi", "jaipur", "train"],
      ["jaipur", "somewhere", "car"],
    ]);
  });

  it("estimates only legs with coordinates on both ends", () => {
    const [known, unknown] = buildLegs([delhi, jaipur, somewhere], []);
    expect(known.estimate!.km).toBeGreaterThan(200);
    expect(unknown.estimate).toBeNull();
  });

  it("returns no legs for a single stop", () => {
    expect(buildLegs([delhi], [])).toEqual([]);
  });
});

describe("routeTotals and formatting", () => {
  it("adds up the known legs", () => {
    const legs = buildLegs([delhi, jaipur, delhi], []);
    const total = routeTotals(legs);
    expect(total.km).toBeCloseTo(legs[0].estimate!.km * 2, 5);
  });

  it("formats distance and time for people", () => {
    expect(fmtKm(1234.4)).toBe("1,234 km");
    expect(fmtEstimate({ km: 294, minutes: 324 })).toBe("~294 km · ~5h 24m");
  });
});
