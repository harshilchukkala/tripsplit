import { HttpError } from "@/lib/server/errors";
import { handle } from "@/lib/server/http";
import { RATE_LIMITS } from "@/lib/server/rateLimit";

const CURRENCY_CODE = /^[A-Z]{3}$/;
const TIMEOUT_MS = 5000;
/** Reference rates update daily; an hour of upstream caching is plenty fresh. */
const UPSTREAM_REVALIDATE_S = 3600;

interface FrankfurterResponse {
  date?: string;
  rates?: Record<string, number>;
}

/** Upstream mirrors of the Frankfurter API, tried in order. */
function sources(from: string, to: string): string[] {
  return [`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, `https://api.frankfurter.app/latest?from=${from}&to=${to}`];
}

/** Live exchange rate lookup (Frankfurter, no API key). The UI always lets the user override the rate. */
export const GET = handle(
  async (req) => {
    const from = (req.nextUrl.searchParams.get("from") ?? "").toUpperCase();
    const to = (req.nextUrl.searchParams.get("to") ?? "").toUpperCase();
    if (!CURRENCY_CODE.test(from) || !CURRENCY_CODE.test(to)) throw new HttpError(400, "Bad currency");
    if (from === to) return { rate: 1 };
    for (const url of sources(from, to)) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: UPSTREAM_REVALIDATE_S } });
        if (!r.ok) continue;
        const d = (await r.json()) as FrankfurterResponse;
        const rate = d.rates?.[to];
        if (typeof rate === "number") return { rate, date: d.date };
      } catch {
        // network error or timeout: try the next mirror
      }
    }
    throw new HttpError(503, "Live rates are unavailable right now. Enter the rate manually.");
  },
  { rateLimit: RATE_LIMITS.fx },
);
