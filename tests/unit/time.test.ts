import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  fmtDate,
  fmtDateTime,
  fmtDay,
  fmtDuration,
  fmtShortDate,
  fmtTime,
  fromLocalInput,
  timeAgo,
  toLocalInput,
  todayIn,
  toZonedParts,
  zonedTime,
} from "@/lib/time";

const KOLKATA = "Asia/Kolkata";
const LONDON = "Europe/London";

/** Instants every `stepMin` minutes between two ISO times (inclusive start, exclusive end). */
function instants(from: string, to: string, stepMin: number): string[] {
  const out: string[] = [];
  for (let t = Date.parse(from); t < Date.parse(to); t += stepMin * 60_000) out.push(new Date(t).toISOString());
  return out;
}

describe("zonedTime", () => {
  it("converts a wall-clock time in Asia/Kolkata (UTC+5:30) to an instant", () => {
    expect(zonedTime("2026-12-12", "00:00", KOLKATA)).toBe("2026-12-11T18:30:00.000Z");
    expect(zonedTime("2026-01-01", "05:30", KOLKATA)).toBe("2026-01-01T00:00:00.000Z");
  });

  it("follows Europe/London daylight saving (GMT in winter, BST in summer)", () => {
    expect(zonedTime("2026-01-15", "09:00", LONDON)).toBe("2026-01-15T09:00:00.000Z");
    expect(zonedTime("2026-07-01", "09:00", LONDON)).toBe("2026-07-01T08:00:00.000Z");
  });

  it("moves a non-existent spring-forward time to a real instant after the gap", () => {
    // 01:30 on 29 Mar 2026 does not exist in London (clocks jump 01:00 -> 02:00).
    const iso = zonedTime("2026-03-29", "01:30", LONDON);
    expect(Number.isNaN(Date.parse(iso))).toBe(false);
    expect(toZonedParts(iso, LONDON)).toEqual({ date: "2026-03-29", time: "02:30" });
  });

  it("treats a missing time as midnight", () => {
    expect(zonedTime("2026-06-01", "", KOLKATA)).toBe("2026-05-31T18:30:00.000Z");
  });
});

describe("toZonedParts", () => {
  it("splits an instant into local date and time", () => {
    expect(toZonedParts("2026-01-01T18:29:00Z", KOLKATA)).toEqual({ date: "2026-01-01", time: "23:59" });
    expect(toZonedParts("2026-01-01T18:30:00Z", KOLKATA)).toEqual({ date: "2026-01-02", time: "00:00" });
    expect(toZonedParts("2026-07-01T23:30:00Z", LONDON)).toEqual({ date: "2026-07-02", time: "00:30" });
  });

  it("round-trips every instant in Asia/Kolkata exactly", () => {
    for (const iso of instants("2026-12-30T00:00:00Z", "2027-01-02T00:00:00Z", 37)) {
      const p = toZonedParts(iso, KOLKATA);
      const back = zonedTime(p.date, p.time, KOLKATA);
      expect(Date.parse(back)).toBe(Math.floor(Date.parse(iso) / 60_000) * 60_000);
    }
  });

  it("round-trips wall-clock parts across both London DST switches", () => {
    const spring = instants("2026-03-28T20:00:00Z", "2026-03-29T06:00:00Z", 15);
    const autumn = instants("2026-10-24T20:00:00Z", "2026-10-25T06:00:00Z", 15);
    for (const iso of [...spring, ...autumn]) {
      const p = toZonedParts(iso, LONDON);
      expect(toZonedParts(zonedTime(p.date, p.time, LONDON), LONDON)).toEqual(p);
    }
  });
});

describe("addDays", () => {
  it("adds and subtracts calendar days across month, year and leap boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-05-10", 0)).toBe("2026-05-10");
  });
});

describe("formatting", () => {
  it('fmtShortDate gives "Fri, 12 Dec" in the trip time zone', () => {
    expect(fmtShortDate("2025-12-12T10:00:00Z", KOLKATA)).toBe("Fri, 12 Dec");
    // 20:00 UTC on the 11th is already the 12th in India.
    expect(fmtShortDate("2025-12-11T20:00:00Z", KOLKATA)).toBe("Fri, 12 Dec");
    expect(fmtShortDate("2025-12-11T20:00:00Z", "UTC")).toBe("Thu, 11 Dec");
  });

  it("fmtShortDate falls back to the ISO date for an unknown time zone", () => {
    expect(fmtShortDate("2025-12-12T10:00:00Z", "Not/AZone")).toBe("2025-12-12");
  });

  it("fmtDay formats a calendar day without shifting it", () => {
    expect(fmtDay("2025-12-12")).toBe("Fri, 12 Dec");
    expect(fmtDay("2026-01-01")).toBe("Thu, 1 Jan");
  });

  it("fmtTime gives a lower-case 12-hour time in the trip time zone", () => {
    expect(fmtTime("2026-01-01T14:00:00Z", KOLKATA)).toMatch(/^7:30\spm$/u);
    expect(fmtTime("2026-01-01T14:00:00Z", "Not/AZone")).toBe("");
  });

  it("fmtDate and fmtDateTime use the trip time zone", () => {
    expect(fmtDate("2026-01-01T20:00:00Z", KOLKATA)).toBe("2 Jan");
    expect(fmtDateTime("2026-01-01T14:00:00Z", KOLKATA)).toMatch(/^1 Jan, 7:30\spm$/u);
    expect(fmtDate("2026-01-01T20:00:00Z", "Not/AZone")).toBe("2026-01-01");
  });
});

describe("datetime-local inputs", () => {
  it("toLocalInput renders the instant in the trip time zone", () => {
    expect(toLocalInput("2026-01-01T00:00:00Z", KOLKATA)).toBe("2026-01-01T05:30");
    expect(toLocalInput("2026-07-01T08:00:00Z", LONDON)).toBe("2026-07-01T09:00");
    expect(toLocalInput(null, KOLKATA)).toBe("");
  });

  it("fromLocalInput is the inverse of toLocalInput", () => {
    expect(fromLocalInput("2026-01-01T05:30", KOLKATA)).toBe("2026-01-01T00:00:00.000Z");
    expect(fromLocalInput("", KOLKATA)).toBeNull();
    for (const iso of ["2026-03-29T03:15:00.000Z", "2026-10-25T12:00:00.000Z", "2026-12-31T23:45:00.000Z"]) {
      for (const tz of [KOLKATA, LONDON]) expect(fromLocalInput(toLocalInput(iso, tz), tz)).toBe(iso);
    }
  });
});

describe("fmtDuration", () => {
  it.each([
    [0, "1m"],
    [0.2, "1m"],
    [30, "30m"],
    [60, "1h"],
    [90, "1h 30m"],
    [125, "2h 5m"],
    [1440, "1d"],
    [1500, "1d 1h"],
    [3000, "2d 2h"],
  ])("%d minutes -> %s", (minutes, expected) => {
    expect(fmtDuration(minutes)).toBe(expected);
  });
});

describe("clock-relative helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("timeAgo buckets elapsed time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));
    expect(timeAgo("2026-06-01T11:59:30Z")).toBe("just now");
    expect(timeAgo("2026-06-01T11:50:00Z")).toBe("10m ago");
    expect(timeAgo("2026-06-01T09:00:00Z")).toBe("3h ago");
    expect(timeAgo("2026-05-29T12:00:00Z")).toBe("3d ago");
  });

  it("todayIn returns the local calendar day of the time zone", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T20:00:00Z"));
    expect(todayIn(KOLKATA)).toBe("2026-06-02");
    expect(todayIn(LONDON)).toBe("2026-06-01");
  });
});
