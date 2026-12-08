import { HttpError } from "./errors";

/**
 * In-memory token-bucket rate limiting keyed by client IP.
 *
 * Best effort and per instance: every server process (or serverless function instance) keeps its
 * own buckets, so the effective limit across a fleet is a multiple of these numbers and buckets
 * reset on cold starts. That is enough to blunt join-code guessing, demo/trip spam and abuse of
 * the proxied third-party APIs; a shared store (e.g. Redis) would be the next step at scale.
 */

/** A limit of `capacity` requests that refills evenly over `windowMs`. */
export interface RatePolicy {
  /** Bucket name, so different endpoints do not share a budget. */
  name: string;
  capacity: number;
  windowMs: number;
}

const MINUTE_MS = 60_000;

/** Per-IP limits for the public or costly endpoints. */
export const RATE_LIMITS = {
  demo: { name: "demo", capacity: 20, windowMs: MINUTE_MS },
  createTrip: { name: "create-trip", capacity: 20, windowMs: MINUTE_MS },
  joinLookup: { name: "join-lookup", capacity: 60, windowMs: MINUTE_MS },
  join: { name: "join", capacity: 20, windowMs: MINUTE_MS },
  geocode: { name: "geocode", capacity: 60, windowMs: MINUTE_MS },
  fx: { name: "fx", capacity: 60, windowMs: MINUTE_MS },
  suggest: { name: "suggest", capacity: 20, windowMs: MINUTE_MS },
} satisfies Record<string, RatePolicy>;

/** Above this many tracked keys, full (idle) buckets are swept so memory stays bounded. */
const MAX_TRACKED_KEYS = 10_000;

interface Bucket {
  tokens: number;
  updatedAt: number;
  /** When the bucket will be full again; after that it carries no information and can be dropped. */
  fullAt: number;
}

/** Outcome of one rate-limit check. */
export interface RateDecision {
  allowed: boolean;
  /** Whole seconds until one more request would be allowed (0 when allowed). */
  retryAfterSec: number;
}

/** A set of token buckets. Exported as a class so tests can drive it with their own clock. */
export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(private now: () => number = Date.now) {}

  /** Takes one token from `key`'s bucket under `policy`. */
  take(policy: RatePolicy, key: string): RateDecision {
    const now = this.now();
    const ratePerMs = policy.capacity / policy.windowMs;
    const id = `${policy.name}:${key}`;
    const bucket = this.buckets.get(id) ?? { tokens: policy.capacity, updatedAt: now, fullAt: now };
    bucket.tokens = Math.min(policy.capacity, bucket.tokens + (now - bucket.updatedAt) * ratePerMs);
    bucket.updatedAt = now;
    const allowed = bucket.tokens >= 1;
    if (allowed) bucket.tokens -= 1;
    bucket.fullAt = now + (policy.capacity - bucket.tokens) / ratePerMs;
    this.buckets.set(id, bucket);
    if (this.buckets.size > MAX_TRACKED_KEYS) this.sweep(now);
    if (allowed) return { allowed, retryAfterSec: 0 };
    return { allowed, retryAfterSec: Math.max(1, Math.ceil((1 - bucket.tokens) / ratePerMs / 1000)) };
  }

  /** Forgets every bucket. */
  reset(): void {
    this.buckets.clear();
  }

  /** Drops buckets that have refilled completely. */
  private sweep(now: number): void {
    for (const [id, b] of this.buckets) if (b.fullAt <= now) this.buckets.delete(id);
  }
}

const limiter = new RateLimiter();

/**
 * Best-effort client IP: first hop of `x-forwarded-for` (set by Vercel / the reverse proxy),
 * then `x-real-ip`. Requests with neither share one "unknown" bucket.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/** Rate limiting is off under the test runner (unit tests drive `RateLimiter` directly) or with RATE_LIMIT=off. */
function enabled(): boolean {
  return process.env.RATE_LIMIT !== "off" && process.env.NODE_ENV !== "test";
}

/** Throws a 429 HttpError with `Retry-After` when the caller is over `policy`. */
export function enforceRateLimit(policy: RatePolicy, headers: Headers): void {
  if (!enabled()) return;
  const decision = limiter.take(policy, clientIp(headers));
  if (!decision.allowed)
    throw new HttpError(429, "Too many requests. Please wait a moment and try again.", undefined, {
      "Retry-After": String(decision.retryAfterSec),
    });
}
