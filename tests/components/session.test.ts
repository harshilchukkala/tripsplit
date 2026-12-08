import { afterEach, describe, expect, it, vi } from "vitest";
import { activeToken, allSessions, forgetTrip, getSession, saveIdentity, setActive, updateTripName } from "@/lib/client/session";

const KEY = "tripsplit:sessions";

describe("client session store", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts empty", () => {
    expect(allSessions()).toEqual({});
    expect(getSession("t1")).toBeNull();
    expect(activeToken("t1")).toBeNull();
  });

  it("saves an identity, makes it active and persists it to localStorage", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T00:00:00Z"));
    saveIdentity({ tripId: "t1", tripName: "Goa", memberId: "m1", token: "tok-1", name: "Aman", role: "admin" });
    expect(getSession("t1")).toEqual({
      tripName: "Goa",
      active: "m1",
      tokens: { m1: { token: "tok-1", name: "Aman", role: "admin" } },
      savedAt: Date.parse("2026-06-01T00:00:00Z"),
    });
    expect(activeToken("t1")).toBe("tok-1");
    expect(JSON.parse(localStorage.getItem(KEY) ?? "{}")).toHaveProperty("t1.active", "m1");
  });

  it("keeps several identities per trip (demo switcher) and switches between them", () => {
    saveIdentity({ tripId: "t1", tripName: "Rajasthan", memberId: "aman", token: "tok-a", name: "Aman", role: "admin" });
    saveIdentity({
      tripId: "t1",
      tripName: "Rajasthan",
      memberId: "riya",
      token: "tok-r",
      name: "Riya",
      role: "member",
      makeActive: false,
    });
    expect(getSession("t1")?.active).toBe("aman");
    expect(Object.keys(getSession("t1")?.tokens ?? {})).toEqual(["aman", "riya"]);
    setActive("t1", "riya");
    expect(activeToken("t1")).toBe("tok-r");
  });

  it("ignores setActive for an identity it does not hold", () => {
    saveIdentity({ tripId: "t1", tripName: "Goa", memberId: "m1", token: "tok-1", name: "Aman" });
    setActive("t1", "stranger");
    setActive("unknown-trip", "m1");
    expect(getSession("t1")?.active).toBe("m1");
    expect(getSession("unknown-trip")).toBeNull();
  });

  it("keeps the old trip name when a later save passes an empty one", () => {
    saveIdentity({ tripId: "t1", tripName: "Goa", memberId: "m1", token: "tok-1", name: "Aman" });
    saveIdentity({ tripId: "t1", tripName: "", memberId: "m2", token: "tok-2", name: "Riya" });
    expect(getSession("t1")?.tripName).toBe("Goa");
    updateTripName("t1", "Goa 2026");
    expect(getSession("t1")?.tripName).toBe("Goa 2026");
    updateTripName("missing", "x");
    expect(getSession("missing")).toBeNull();
  });

  it("forgets one trip without touching others", () => {
    saveIdentity({ tripId: "t1", tripName: "Goa", memberId: "m1", token: "tok-1", name: "Aman" });
    saveIdentity({ tripId: "t2", tripName: "Leh", memberId: "m9", token: "tok-9", name: "Aman" });
    forgetTrip("t1");
    expect(getSession("t1")).toBeNull();
    expect(activeToken("t2")).toBe("tok-9");
  });

  it("recovers from corrupted storage", () => {
    localStorage.setItem(KEY, "{not json");
    expect(allSessions()).toEqual({});
    saveIdentity({ tripId: "t1", tripName: "Goa", memberId: "m1", token: "tok-1", name: "Aman" });
    expect(activeToken("t1")).toBe("tok-1");
  });
});
