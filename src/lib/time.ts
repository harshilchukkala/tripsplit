/** Offset (ms) of a time zone from UTC at a given instant. */
export function tzOffsetMs(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - Math.floor(at / 1000) * 1000;
}

/** Instant for a wall-clock time "YYYY-MM-DD" + "HH:mm" in a time zone. */
export function zonedTime(date: string, time: string, timeZone: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0);
  const off = tzOffsetMs(guess, timeZone);
  let t = guess - off;
  const off2 = tzOffsetMs(t, timeZone);
  if (off2 !== off) t = guess - off2;
  return new Date(t).toISOString();
}

/** Split an instant into wall-clock date and time strings in a time zone. */
export function toZonedParts(iso: string, timeZone: string): { date: string; time: string } {
  const at = new Date(iso).getTime();
  const local = new Date(at + tzOffsetMs(at, timeZone));
  const s = local.toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function todayIn(timeZone: string): string {
  return toZonedParts(new Date().toISOString(), timeZone).date;
}

export function fmtDate(iso: string, timeZone: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  try {
    return new Intl.DateTimeFormat("en-IN", { timeZone, ...opts }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function fmtDateTime(iso: string, timeZone: string): string {
  return fmtDate(iso, timeZone, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function fmtDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = Math.round(minutes % 60);
  if (d) return `${d}d${h ? ` ${h}h` : ""}`;
  return `${h}h${m ? ` ${m}m` : ""}`;
}

export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

/** Short date like "Fri, 12 Dec" in the trip's time zone. */
export function fmtShortDate(iso: string, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).formatToParts(
      new Date(iso),
    );
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("weekday")}, ${get("day")} ${get("month")}`;
  } catch {
    return iso.slice(0, 10);
  }
}

/** Short date for a calendar day "YYYY-MM-DD" (no time zone shift). */
export function fmtDay(day: string): string {
  return fmtShortDate(`${day}T12:00:00Z`, "UTC");
}

/** Time like "7:30 pm" in the trip's time zone. */
export function fmtTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso)).toLowerCase();
  } catch {
    return "";
  }
}

/** Value for an <input type="datetime-local"> showing `iso` in the trip's time zone. */
export function toLocalInput(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  const p = toZonedParts(iso, timeZone);
  return `${p.date}T${p.time}`;
}

/** Instant for a datetime-local value interpreted in the trip's time zone. */
export function fromLocalInput(value: string, timeZone: string): string | null {
  return value ? zonedTime(value.slice(0, 10), value.slice(11, 16), timeZone) : null;
}
