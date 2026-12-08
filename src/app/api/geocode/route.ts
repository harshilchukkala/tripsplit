import { NextResponse, type NextRequest } from "next/server";

/** Place search for map pins via OpenStreetMap Nominatim (free, no key). Failures just mean no pin. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 120);
  if (q.length < 2) return NextResponse.json({ results: [] });
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, {
      headers: { "User-Agent": "TripSplit/1.0 (group trip planner)", "Accept-Language": "en" },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 86400 },
    });
    if (!r.ok) throw new Error(String(r.status));
    const d = (await r.json()) as { display_name: string; lat: string; lon: string }[];
    return NextResponse.json({ results: d.map((x) => ({ label: x.display_name, lat: +x.lat, lng: +x.lon })) });
  } catch {
    return NextResponse.json({ results: [], error: "Place search is unavailable right now" }, { status: 200 });
  }
}
