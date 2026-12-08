import { NextRequest } from "next/server";
import { computeBalances } from "@/lib/money/balances";
import { addDays, todayIn, zonedTime } from "@/lib/time";
import type { TripState } from "@/lib/types";
import { POST as createTripRoute } from "@/app/api/trips/route";
import { GET as getTripRoute } from "@/app/api/trips/[id]/route";
import { POST as joinRoute } from "@/app/api/join/[code]/route";
import { POST as addExpenseRoute } from "@/app/api/trips/[id]/expenses/route";

/**
 * Any exported App Router route handler. `Promise<never>` lets handlers with differently shaped
 * params (`{ id }`, `{ id, eid }`, ...) share one helper; the caller supplies matching `params`.
 */
type Handler = (req: NextRequest, ctx: { params: Promise<never> }) => Promise<Response>;

export interface CallOptions {
  /** Dynamic route segments, e.g. `{ id: tripId, eid: expenseId }`. */
  params?: Record<string, string>;
  method?: string;
  token?: string | null;
  /** JSON-serialised as the request body. */
  body?: unknown;
  /** Sent as-is instead of `body` (for malformed JSON tests). */
  rawBody?: string;
}

export interface ApiResult<T> {
  status: number;
  data: T;
}

/** Error body every failing route returns. */
export interface ApiError {
  error: string;
  data?: unknown;
}

// Each request gets its own client IP so per-IP rate limits never throttle the suite.
let ipCounter = Math.floor(Math.random() * 1_000_000);
const nextIp = () => {
  ipCounter += 1;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
};

/** Calls a route handler directly with a real NextRequest, like Next.js would. */
export async function call<T = ApiError>(handler: Handler, opts: CallOptions = {}): Promise<ApiResult<T>> {
  const params = opts.params ?? {};
  const path = Object.values(params).join("/") || "root";
  const hasBody = opts.rawBody !== undefined || opts.body !== undefined;
  const headers = new Headers({ "x-forwarded-for": nextIp() });
  if (hasBody) headers.set("content-type", "application/json");
  if (opts.token) headers.set("x-member-token", opts.token);
  const req = new NextRequest(`http://localhost/api/test/${path}`, {
    method: opts.method ?? (hasBody ? "POST" : "GET"),
    headers,
    body: opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
  });
  // Like Next.js, static routes (no dynamic segments) receive no params object at all.
  const res = await handler(req, { params: Promise.resolve(opts.params) as Promise<never> });
  return { status: res.status, data: (await res.json()) as T };
}

export const TZ = "Asia/Kolkata";

/** Trip dates relative to today, so "joining now" is mid-trip: day 1 is three days ago. */
export function tripDates() {
  const start = addDays(todayIn(TZ), -3);
  return { start, end: addDays(start, 6) };
}

/** Instant at `time` on trip day `day` (1-based) in the trip time zone. */
export function onDay(day: number, time = "12:00"): string {
  return zonedTime(addDays(tripDates().start, day - 1), time, TZ);
}

export interface CreatedTrip {
  tripId: string;
  memberId: string;
  token: string;
  joinCode: string;
}

/** Creates a trip (the caller becomes its admin) and fails loudly if the API refuses. */
export async function createTrip(overrides: Record<string, unknown> = {}): Promise<CreatedTrip> {
  const { start, end } = tripDates();
  const res = await call<CreatedTrip>(createTripRoute, {
    body: {
      name: "Test trip",
      origin: "Delhi",
      destination: "Jaipur",
      startDate: start,
      endDate: end,
      creatorName: "Aman",
      timezone: TZ,
      ...overrides,
    },
  });
  if (res.status !== 200) throw new Error(`createTrip failed: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
}

export interface Joined {
  tripId: string;
  memberId: string;
  token: string;
}

/** Joins a trip by invite code as a new person. */
export async function join(code: string, name: string): Promise<Joined> {
  const res = await call<Joined>(joinRoute, { params: { code }, body: { name } });
  if (res.status !== 200) throw new Error(`join failed: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
}

/** Full trip state as the given member sees it. */
export async function state(tripId: string, token: string): Promise<TripState> {
  const res = await call<TripState>(getTripRoute, { params: { id: tripId }, token });
  if (res.status !== 200) throw new Error(`state failed: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
}

/** Net balance per member id, computed from the live state exactly as the UI does. */
export async function nets(tripId: string, token: string): Promise<Record<string, number>> {
  const s = await state(tripId, token);
  return Object.fromEntries(computeBalances(s.members, s.expenses, s.payments).map((b) => [b.memberId, b.net]));
}

/** A valid expense body; override any field. */
export function expenseBody(paidBy: string, participants: string[], overrides: Record<string, unknown> = {}) {
  return {
    title: "Dinner",
    amount: 90000,
    category: "food",
    occurredAt: onDay(1, "20:00"),
    paidBy,
    splitType: "equal",
    splits: participants.map((memberId) => ({ memberId, weight: 1 })),
    ...overrides,
  };
}

/** Posts an expense and returns the raw result (status + body). */
export function postExpense(tripId: string, token: string, body: unknown) {
  return call<{ id: string } & Partial<ApiError>>(addExpenseRoute, { params: { id: tripId }, token, body });
}
