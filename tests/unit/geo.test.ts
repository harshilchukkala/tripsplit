import { describe, expect, it } from "vitest";
import { estimateLeg, haversineKm } from "@/lib/geo";
import { TRAVEL_MODES, type TravelMode } from "@/lib/types";

const DELHI = { lat: 28.6139, lng: 77.209 };
const JAIPUR = { lat: 26.9124, lng: 75.7873 };

/** estimateLeg for two stops that both have coordinates (fails the test if it returns null). */
function leg(a: typeof DELHI, b: typeof DELHI, mode: TravelMode) {
  const out = estimateLeg(a, b, mode);
  if (!out) throw new Error("expected an estimate");
  return out;
}

describe("haversineKm", () => {
  it("measures Delhi to Jaipur at roughly 230-240 km in a straight line", () => {
    const km = haversineKm(DELHI, JAIPUR);
    expect(km).toBeGreaterThan(230);
    expect(km).toBeLessThan(240);
  });

  it("is symmetric and zero for the same point", () => {
    expect(haversineKm(DELHI, JAIPUR)).toBeCloseTo(haversineKm(JAIPUR, DELHI), 9);
    expect(haversineKm(DELHI, DELHI)).toBe(0);
  });

  it("gives half the earth's circumference for antipodal points", () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 })).toBeCloseTo(Math.PI * 6371, 3);
  });
});

describe("estimateLeg", () => {
  it("returns null when either stop has no coordinates", () => {
    expect(estimateLeg({ lat: null, lng: null }, { ...JAIPUR }, "car")).toBeNull();
    expect(estimateLeg({ ...DELHI }, { lat: 26.9, lng: null }, "train")).toBeNull();
  });

  it("adds a road detour to the straight-line distance", () => {
    const car = leg(DELHI, JAIPUR, "car");
    expect(car.km).toBeGreaterThan(haversineKm(DELHI, JAIPUR));
    expect(car.minutes).toBeGreaterThan(4 * 60);
    expect(car.minutes).toBeLessThan(7 * 60);
  });

  it("gives a positive estimate for every travel mode and makes flying the fastest over long distances", () => {
    const far = { lat: 19.076, lng: 72.8777 }; // Mumbai
    const est = Object.fromEntries(TRAVEL_MODES.map((m) => [m, leg(DELHI, far, m)]));
    for (const m of TRAVEL_MODES) {
      expect(est[m].km).toBeGreaterThan(0);
      expect(est[m].minutes).toBeGreaterThan(0);
    }
    expect(Math.min(...TRAVEL_MODES.map((m) => est[m].minutes))).toBe(est.flight.minutes);
    expect(Math.max(...TRAVEL_MODES.map((m) => est[m].minutes))).toBe(est.walk.minutes);
  });
});
