import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTrip } from "@/lib/client/useTrip";
import { saveIdentity } from "@/lib/client/session";
import { sampleState } from "./trip-fixture";

const TRIP = "t_sample00001";

/** A fake server: GET trip state, GET rev, and one write endpoint. Counts trip loads. */
function fakeServer() {
  const server = { rev: 1, loads: 0, revStatus: 200, writeStatus: 200 };
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.endsWith("/rev")) return json({ rev: server.rev }, server.revStatus);
    if (url === `/api/trips/${TRIP}` && (init?.method ?? "GET") === "GET") {
      server.loads++;
      const state = sampleState();
      return json({ ...state, trip: { ...state.trip, rev: server.rev } });
    }
    if (server.writeStatus !== 200) return json({ error: "Someone else changed this expense." }, server.writeStatus);
    server.rev++;
    return json({ id: "e_new" });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { server, fetchMock };
}

describe("useTrip", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    saveIdentity({ tripId: TRIP, tripName: "Rajasthan Trip", memberId: "m_aman0000001", token: "token-aman", name: "Aman", role: "admin" });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("loads the trip with the saved member token", async () => {
    const { fetchMock } = fakeServer();
    const { result } = renderHook(() => useTrip(TRIP));
    await waitFor(() => expect(result.current.state?.trip.name).toBe("Rajasthan Trip"));
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Record<string, string>)["x-member-token"]).toBe("token-aman");
  });

  it("reports a clear error when this device has not joined the trip", async () => {
    fakeServer();
    const { result } = renderHook(() => useTrip("t_unknown0001"));
    await waitFor(() => expect(result.current.error?.status).toBe(401));
    expect(result.current.state).toBeNull();
  });

  it("refetches only when the revision changed", async () => {
    const { server } = fakeServer();
    const { result } = renderHook(() => useTrip(TRIP));
    await waitFor(() => expect(result.current.state).not.toBeNull());
    expect(server.loads).toBe(1);

    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(server.loads).toBe(1); // nothing changed

    server.rev = 2; // someone else saved something
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    await waitFor(() => expect(server.loads).toBe(2));
  });

  it("marks the connection lost when a poll fails and recovers on the next one", async () => {
    const { server } = fakeServer();
    const { result } = renderHook(() => useTrip(TRIP));
    await waitFor(() => expect(result.current.state).not.toBeNull());
    server.revStatus = 500;
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(result.current.connected).toBe(false);
    server.revStatus = 200;
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(result.current.connected).toBe(true);
  });

  it("reloads after a write so the change is visible immediately", async () => {
    const { server } = fakeServer();
    const { result } = renderHook(() => useTrip(TRIP));
    await waitFor(() => expect(result.current.state).not.toBeNull());
    await act(() => result.current.mutate("/expenses", "POST", { title: "Chai" }));
    expect(server.loads).toBe(2);
  });

  it("pulls the latest data and rethrows on an edit conflict", async () => {
    const { server } = fakeServer();
    server.writeStatus = 409;
    const { result } = renderHook(() => useTrip(TRIP));
    await waitFor(() => expect(result.current.state).not.toBeNull());
    await act(async () => {
      await expect(result.current.mutate("/expenses/e1", "PUT", {})).rejects.toMatchObject({ status: 409 });
    });
    expect(server.loads).toBe(2);
  });
});
