import { NextResponse, type NextRequest } from "next/server";
import { DatabaseError } from "pg";
import { ZodError } from "zod";
import { MoneyError } from "../money/split";
import { HttpError, notFound } from "./errors";
import { ID_PATTERN, JOIN_CODE_PATTERN } from "./ids";
import { enforceRateLimit, type RatePolicy } from "./rateLimit";
import { writeTx, type WriteCtx, type WriteOptions } from "./repo";

/** Dynamic route segment values, e.g. `{ id, eid }`. */
export type RouteParams = Record<string, string>;

/** Second argument Next.js passes to a route handler. */
export type Ctx<P extends RouteParams> = { params: Promise<P> };

/** Largest JSON body we accept. Real payloads are a few KB at most. */
export const MAX_BODY_BYTES = 64 * 1024;

/** Every API response is per-user, live data: never cache it anywhere. */
const NO_STORE = { "Cache-Control": "no-store" };

/** Expected shape of each dynamic segment name used under src/app/api. Unknown names pass through. */
const PARAM_PATTERNS: Record<string, RegExp> = {
  id: ID_PATTERN,
  mid: ID_PATTERN,
  sid: ID_PATTERN,
  eid: ID_PATTERN,
  pid: ID_PATTERN,
  code: JOIN_CODE_PATTERN,
};

/** Postgres error codes that mean "someone changed this concurrently" rather than a server bug. */
const PG_UNIQUE_VIOLATION = "23505";
const PG_FOREIGN_KEY_VIOLATION = "23503";

/** The member token a client sends with trip-scoped requests (header `x-member-token`). */
export const tokenOf = (req: NextRequest): string | null => req.headers.get("x-member-token");

/** Options for `handle`. */
export interface HandleOptions {
  /** Per-IP limit to apply before anything else runs. */
  rateLimit?: RatePolicy;
}

function json(payload: unknown, status = 200, headers: Record<string, string> = {}): NextResponse {
  return NextResponse.json(payload, { status, headers: { ...NO_STORE, ...headers } });
}

/** Turns any thrown value into a safe JSON error response. Internal details are only logged. */
function errorResponse(e: unknown): NextResponse {
  if (e instanceof HttpError) return json({ error: e.message, data: e.data }, e.status, e.headers);
  if (e instanceof MoneyError) return json({ error: e.message }, 400);
  if (e instanceof ZodError) {
    const first = e.issues[0];
    return json({ error: `${first.path.join(".") || "input"}: ${first.message}` }, 400);
  }
  if (e instanceof DatabaseError && (e.code === PG_UNIQUE_VIOLATION || e.code === PG_FOREIGN_KEY_VIOLATION))
    return json({ error: "Someone else changed this at the same time. Refresh and try again." }, 409);
  console.error(e);
  return json({ error: "Something went wrong on the server. Please try again." }, 500);
}

/** 404s any dynamic segment that does not look like one of our ids, before it reaches the database. */
function assertParams(params: RouteParams): void {
  for (const [name, value] of Object.entries(params)) {
    const pattern = PARAM_PATTERNS[name];
    if (pattern && !pattern.test(value)) throw notFound();
  }
}

/**
 * Wraps a route handler: optional rate limit, route param validation, JSON + no-store response,
 * and error mapping (HttpError, MoneyError and validation errors keep their message; anything
 * else becomes a generic 500 without stack traces or SQL).
 */
export function handle<P extends RouteParams>(fn: (req: NextRequest, params: P) => Promise<unknown>, opts: HandleOptions = {}) {
  return async (req: NextRequest, ctx: Ctx<P>): Promise<Response> => {
    try {
      if (opts.rateLimit) enforceRateLimit(opts.rateLimit, req.headers);
      // Static routes get no params object at all.
      const params = ((await ctx?.params) ?? {}) as P;
      assertParams(params);
      const out = await fn(req, params);
      if (out instanceof Response) {
        out.headers.set("Cache-Control", NO_STORE["Cache-Control"]);
        return out;
      }
      return json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Reads the request body as text, refusing anything over MAX_BODY_BYTES without buffering it all. */
async function readCapped(req: NextRequest): Promise<string> {
  const tooLarge = () => new HttpError(413, "Request is too large");
  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) throw tooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Parses and validates a JSON request body (at most MAX_BODY_BYTES) with a zod schema. */
export async function body<T>(req: NextRequest, schema: { parse: (v: unknown) => T }): Promise<T> {
  const text = await readCapped(req);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
  return schema.parse(raw);
}

/** Trip mutation route without a request body: auth, lock and logging come from writeTx. */
export function mutate<P extends RouteParams>(opts: WriteOptions, fn: (ctx: WriteCtx, params: P) => Promise<unknown>) {
  return handle<P>(async (req, params) => writeTx(params.id, tokenOf(req), opts, (ctx) => fn(ctx, params)));
}

/** Trip mutation route with a JSON body. The body is validated before the trip row is locked. */
export function mutateWith<T, P extends RouteParams>(
  schema: { parse: (v: unknown) => T },
  opts: WriteOptions,
  fn: (ctx: WriteCtx, input: T, params: P) => Promise<unknown>,
) {
  return handle<P>(async (req, params) => {
    const input = await body(req, schema);
    return writeTx(params.id, tokenOf(req), opts, (ctx) => fn(ctx, input, params));
  });
}
