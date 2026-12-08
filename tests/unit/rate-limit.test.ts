import { describe, expect, it } from "vitest";
import { clientIp, RateLimiter, type RatePolicy } from "@/lib/server/rateLimit";

const policy: RatePolicy = { name: "test", capacity: 3, windowMs: 60_000 };

/** A limiter driven by a manual clock. */
function limiter() {
  let now = 1_000_000;
  const rl = new RateLimiter(() => now);
  return { rl, advance: (ms: number) => (now += ms) };
}

describe("RateLimiter", () => {
  it("allows a burst up to capacity, then refuses with a Retry-After hint", () => {
    const { rl } = limiter();
    for (let i = 0; i < 3; i++) expect(rl.take(policy, "1.1.1.1")).toEqual({ allowed: true, retryAfterSec: 0 });
    const refused = rl.take(policy, "1.1.1.1");
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(refused.retryAfterSec).toBeLessThanOrEqual(20);
  });

  it("refills evenly over the window", () => {
    const { rl, advance } = limiter();
    for (let i = 0; i < 3; i++) rl.take(policy, "ip");
    expect(rl.take(policy, "ip").allowed).toBe(false);
    advance(20_000); // one token per 20 s
    expect(rl.take(policy, "ip").allowed).toBe(true);
    expect(rl.take(policy, "ip").allowed).toBe(false);
  });

  it("keeps separate buckets per client and per policy", () => {
    const { rl } = limiter();
    for (let i = 0; i < 3; i++) rl.take(policy, "a");
    expect(rl.take(policy, "a").allowed).toBe(false);
    expect(rl.take(policy, "b").allowed).toBe(true);
    expect(rl.take({ ...policy, name: "other" }, "a").allowed).toBe(true);
  });

  it("forgets everything on reset", () => {
    const { rl } = limiter();
    for (let i = 0; i < 4; i++) rl.take(policy, "a");
    rl.reset();
    expect(rl.take(policy, "a").allowed).toBe(true);
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for hop, then x-real-ip, then a shared bucket", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
