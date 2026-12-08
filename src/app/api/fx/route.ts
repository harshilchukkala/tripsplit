import { NextResponse, type NextRequest } from "next/server";

/** Live exchange rate lookup (Frankfurter, no API key). The UI always lets the user override the rate. */
export async function GET(req: NextRequest) {
  const from = (req.nextUrl.searchParams.get("from") ?? "").toUpperCase();
  const to = (req.nextUrl.searchParams.get("to") ?? "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return NextResponse.json({ error: "Bad currency" }, { status: 400 });
  if (from === to) return NextResponse.json({ rate: 1 });
  for (const url of [`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, `https://api.frankfurter.app/latest?from=${from}&to=${to}`]) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5000), next: { revalidate: 3600 } });
      if (!r.ok) continue;
      const d = await r.json();
      const rate = d?.rates?.[to];
      if (typeof rate === "number") return NextResponse.json({ rate, date: d.date });
    } catch {
      /* try next */
    }
  }
  return NextResponse.json({ error: "Live rates are unavailable right now. Enter the rate manually." }, { status: 503 });
}
