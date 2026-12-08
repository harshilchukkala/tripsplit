import { handle } from "@/lib/server/http";
import { RATE_LIMITS } from "@/lib/server/rateLimit";

const MIN_QUERY = 2;
const MAX_QUERY = 120;
const MAX_RESULTS = 5;
const TIMEOUT_MS = 6000;
/** Place lookups change rarely; let Next cache upstream answers for a day. */
const UPSTREAM_REVALIDATE_S = 86_400;

interface NominatimPlace {
  display_name: string;
  lat: string;
  lon: string;
}

/** Place search for map pins via OpenStreetMap Nominatim (free, no key). Failures just mean no pin. */
export const GET = handle(
  async (req) => {
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY);
    if (q.length < MIN_QUERY) return { results: [] };
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${MAX_RESULTS}&q=${encodeURIComponent(q)}`;
      const r = await fetch(url, {
        headers: { "User-Agent": "TripSplit/1.0 (group trip planner)", "Accept-Language": "en" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        next: { revalidate: UPSTREAM_REVALIDATE_S },
      });
      if (!r.ok) throw new Error(`Nominatim responded ${r.status}`);
      const places = (await r.json()) as NominatimPlace[];
      return { results: places.map((p) => ({ label: p.display_name, lat: Number(p.lat), lng: Number(p.lon) })) };
    } catch {
      return { results: [], error: "Place search is unavailable right now" };
    }
  },
  { rateLimit: RATE_LIMITS.geocode },
);
