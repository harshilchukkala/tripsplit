import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, fetchSummaries } from "@/lib/client/api";

/** Stub fetch with one JSON response and return the spy. */
function respond(status: number, payload: unknown) {
  const spy = vi.fn(async () => new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

const lastInit = (spy: ReturnType<typeof vi.fn>) => (spy.mock.calls.at(-1) as unknown as [string, RequestInit])[1];

describe("client api()", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("GETs without a body and sends the member token", async () => {
    const spy = respond(200, { rev: 3 });
    expect(await api<{ rev: number }>("/api/trips/t_1/rev", { token: "tok" })).toEqual({ rev: 3 });
    const init = lastInit(spy);
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(init.cache).toBe("no-store");
    expect(new Headers(init.headers).get("x-member-token")).toBe("tok");
  });

  it("POSTs JSON when a body is given, and honours an explicit method", async () => {
    const spy = respond(200, { ok: true });
    await api("/api/trips", { body: { name: "Goa" } });
    expect(lastInit(spy)).toMatchObject({ method: "POST", body: JSON.stringify({ name: "Goa" }) });
    expect(new Headers(lastInit(spy).headers).get("content-type")).toBe("application/json");
    await api("/api/trips/t_1", { method: "PATCH", body: { name: "Leh" } });
    expect(lastInit(spy).method).toBe("PATCH");
  });

  it("throws ApiError with the server's message and payload on failure", async () => {
    respond(409, { error: "Someone else edited this expense", data: { version: 2 } });
    const err = await api("/api/x", { body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, message: "Someone else edited this expense", data: { version: 2 } });
  });

  it("falls back to a generic message when the error body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>", { status: 502 })),
    );
    await expect(api("/api/x")).rejects.toMatchObject({ status: 502, message: "Request failed (502)" });
  });

  it("reports being offline as status 0", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    await expect(api("/api/x")).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/offline/i) });
  });
});

describe("fetchSummaries", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("skips the request when there are no saved trips", async () => {
    const spy = respond(200, { trips: [] });
    expect(await fetchSummaries([])).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("sends at most 30 trips and returns the server's list", async () => {
    const spy = respond(200, { trips: [{ tripId: "t_1", error: "gone" }] });
    const items = Array.from({ length: 40 }, (_, i) => ({ tripId: `t_${i}`, token: `k${i}` }));
    expect(await fetchSummaries(items)).toEqual([{ tripId: "t_1", error: "gone" }]);
    const sent = JSON.parse(String(lastInit(spy).body)) as { items: unknown[] };
    expect(sent.items).toHaveLength(30);
  });
});
