"use client";

/** An API call that failed: HTTP status (0 when offline), a user-facing message and optional payload. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiOptions {
  /** Defaults to POST when a body is given, GET otherwise. */
  method?: string;
  body?: unknown;
  /** Member token for trip-scoped endpoints, sent as `x-member-token`. */
  token?: string | null;
}

/**
 * JSON fetch against our own API. Never cached; non-2xx responses and network failures
 * are thrown as ApiError with a message that can be shown to the user as is.
 */
export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const hasBody = opts.body !== undefined;
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (hasBody ? "POST" : "GET"),
      headers: {
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
        ...(opts.token ? { "x-member-token": opts.token } : {}),
      },
      body: hasBody ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "You seem to be offline. Check your connection and try again.");
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data as { error?: string; data?: unknown } | null;
    throw new ApiError(res.status, d?.error ?? `Request failed (${res.status})`, d?.data);
  }
  return data as T;
}

/** Headline numbers for one saved trip, as returned by POST /api/summaries. */
export interface TripSummaryOk {
  tripId: string;
  name: string;
  startDate: string;
  endDate: string;
  currency: string;
  status: "active" | "closed";
  members: { name: string }[];
  /** The caller's net balance in the trip's base currency, minor units (> 0: is owed). */
  myNet: number;
}
export type TripSummaryItem = TripSummaryOk | { tripId: string; error: string };

/** Fetch summaries for up to 30 saved trips in one request. */
export async function fetchSummaries(items: { tripId: string; token: string }[]): Promise<TripSummaryItem[]> {
  if (!items.length) return [];
  const r = await api<{ trips: TripSummaryItem[] }>("/api/summaries", { body: { items: items.slice(0, 30) } });
  return r.trips;
}
