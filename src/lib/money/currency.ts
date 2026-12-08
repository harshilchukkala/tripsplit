/** Fallback when Intl does not know a currency code. */
const DEFAULT_MINOR_DIGITS = 2;
/** Memoised minor-unit digits per currency code (Intl lookups are comparatively slow). */
const digitsCache = new Map<string, number>();

/** Number of minor-unit digits for an ISO currency (INR 2, JPY 0, KWD 3). */
export function minorDigits(currency: string): number {
  const cur = currency.toUpperCase();
  const cached = digitsCache.get(cur);
  if (cached !== undefined) return cached;
  let d = DEFAULT_MINOR_DIGITS;
  try {
    d = new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? DEFAULT_MINOR_DIGITS;
  } catch {
    d = DEFAULT_MINOR_DIGITS;
  }
  digitsCache.set(cur, d);
  return d;
}

/** Parse a user-entered decimal string ("1,234.5") into integer minor units without float error. */
export function toMinor(input: string | number, currency: string): number {
  const digits = minorDigits(currency);
  const s = String(input).replace(/[,\s]/g, "").trim();
  if (!/^-?\d*(\.\d*)?$/.test(s) || s === "" || s === "." || s === "-") throw new Error("Invalid amount");
  const neg = s.startsWith("-");
  const [whole, frac = ""] = s.replace("-", "").split(".");
  // round half up on the first dropped digit
  const kept = (frac + "0".repeat(digits)).slice(0, digits);
  const next = Number(frac[digits] ?? "0");
  let v = Number(whole || "0") * 10 ** digits + Number(kept || "0");
  if (next >= 5) v += 1;
  return neg ? -v : v;
}

/** Integer minor units to a decimal amount (e.g. 12345 INR -> 123.45). */
export function fromMinor(minor: number, currency: string): number {
  return minor / 10 ** minorDigits(currency);
}

/** Localised money string (en-IN grouping for INR); `compact` gives 1.2L-style short forms, `sign` forces +/-. */
export function formatMoney(minor: number, currency: string, opts: { compact?: boolean; sign?: boolean } = {}): string {
  const digits = minorDigits(currency);
  const value = minor / 10 ** digits;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
      style: "currency",
      currency,
      notation: opts.compact ? "compact" : "standard",
      minimumFractionDigits: opts.compact ? 0 : value % 1 === 0 ? 0 : digits,
      maximumFractionDigits: opts.compact ? 1 : digits,
      signDisplay: opts.sign ? "exceptZero" : "auto",
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(digits)}`;
  }
}

/** Convert an amount in `from` minor units to `to` minor units at `rate` (1 from = rate to). Rounded half up. */
export function convertMinor(amount: number, from: string, to: string, rate: number): number {
  if (from.toUpperCase() === to.toUpperCase()) return amount;
  const scale = 10 ** (minorDigits(to) - minorDigits(from));
  return Math.round(amount * rate * scale);
}

/** Currencies offered first in pickers. */
export const COMMON_CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD", "JPY", "AUD", "CAD", "NPR", "LKR", "IDR", "MYR", "CHF"];
