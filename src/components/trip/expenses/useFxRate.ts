"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { api } from "@/lib/client/api";

/** Where the exchange rate came from: not needed, being fetched, fetched live, or typed by hand. */
export type FxStatus = "none" | "loading" | "live" | "manual";

/**
 * Fetches a live rate from `currency` to `base` while `needed`, and passes it to `onRate`
 * (rounded to 6 decimals). When the lookup fails the user types the rate ("manual").
 */
export function useFxRate({
  needed,
  currency,
  base,
  onRate,
}: {
  needed: boolean;
  currency: string;
  base: string;
  onRate: (rate: string) => void;
}): FxStatus {
  const [lookup, setLookup] = useState<{ currency: string; ok: boolean } | null>(null);
  const applyRate = useEffectEvent(onRate);

  useEffect(() => {
    if (!needed) return;
    let cancelled = false;
    api<{ rate?: number }>(`/api/fx?from=${encodeURIComponent(currency)}&to=${encodeURIComponent(base)}`)
      .then((d) => {
        if (cancelled) return;
        const ok = typeof d.rate === "number" && d.rate > 0;
        if (ok) applyRate(String(+(d.rate as number).toFixed(6)));
        setLookup({ currency, ok });
      })
      .catch(() => !cancelled && setLookup({ currency, ok: false }));
    return () => {
      cancelled = true;
    };
  }, [needed, currency, base]);

  if (!needed) return "none";
  if (lookup?.currency !== currency) return "loading";
  return lookup.ok ? "live" : "manual";
}
