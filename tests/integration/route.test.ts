import { describe, expect, inject, it } from "vitest";
import { POST as addStopRoute } from "@/app/api/trips/[id]/stops/route";
import { DELETE as deleteStopRoute, PATCH as patchStopRoute } from "@/app/api/trips/[id]/stops/[sid]/route";
import { PUT as setLegRoute } from "@/app/api/trips/[id]/legs/route";
import type { Leg, Stop, TravelMode } from "@/lib/types";
import { call, createTrip, state } from "./api";

/** The travel mode between two stops, or undefined if there is no leg. */
const modeOf = (legs: Leg[], from: Stop, to: Stop) => legs.find((l) => l.fromStopId === from.id && l.toStopId === to.id)?.mode;

/** Stops in route order and the legs between them. */
async function route(tripId: string, token: string) {
  const s = await state(tripId, token);
  return { stops: s.stops, legs: s.legs, names: s.stops.map((x) => x.name) };
}

function addStop(tripId: string, token: string, body: Record<string, unknown>) {
  return call<{ id: string }>(addStopRoute, { params: { id: tripId }, token, body });
}

function setLeg(tripId: string, token: string, from: Stop, to: Stop, mode: TravelMode | string) {
  return call(setLegRoute, { params: { id: tripId }, token, method: "PUT", body: { fromStopId: from.id, toStopId: to.id, mode } });
}

describe.skipIf(!inject("dbReady"))("route API (stops and legs)", () => {
  it("inserts a stop between two stops, inheriting the travel mode of the leg it splits", async () => {
    const t = await createTrip({ origin: "Delhi", destination: "Udaipur", mode: "train" });
    const before = await route(t.tripId, t.token);
    const [delhi] = before.stops;
    const res = await addStop(t.tripId, t.token, {
      name: "Jaipur",
      afterStopId: delhi.id,
      lat: 26.9124,
      lng: 75.7873,
      notes: "Hotel near Hawa Mahal",
    });
    expect(res.status).toBe(200);

    const after = await route(t.tripId, t.token);
    expect(after.names).toEqual(["Delhi", "Jaipur", "Udaipur"]);
    const [, jaipur, udaipur] = after.stops;
    expect(jaipur).toMatchObject({ id: res.data.id, lat: 26.9124, lng: 75.7873, notes: "Hotel near Hawa Mahal" });
    expect(modeOf(after.legs, delhi, jaipur)).toBe("train");
    expect(modeOf(after.legs, jaipur, udaipur)).toBe("train");
  });

  it("appends to the end or prepends to the start", async () => {
    const t = await createTrip({ origin: "A", destination: "B" });
    await addStop(t.tripId, t.token, { name: "Last" });
    await addStop(t.tripId, t.token, { name: "First", afterStopId: null });
    const r = await route(t.tripId, t.token);
    expect(r.names).toEqual(["First", "A", "B", "Last"]);
    for (let i = 1; i < r.stops.length; i++) expect(modeOf(r.legs, r.stops[i - 1], r.stops[i])).toBeDefined();
  });

  it("keeps a consistent unique order with a leg between every adjacent pair under concurrent inserts", async () => {
    const t = await createTrip({ origin: "Start", destination: "End", mode: "bus" });
    const { stops } = await route(t.tripId, t.token);
    const anchors = [stops[0].id, stops[0].id, stops[0].id, null, undefined, stops[1].id, stops[0].id, undefined];
    const results = await Promise.all(anchors.map((afterStopId, i) => addStop(t.tripId, t.token, { name: `Stop ${i}`, afterStopId })));
    expect(results.map((r) => r.status)).toEqual(anchors.map(() => 200));

    const r = await route(t.tripId, t.token);
    expect(r.stops).toHaveLength(2 + anchors.length);
    expect(new Set(r.stops.map((s) => s.position)).size).toBe(r.stops.length);
    expect(new Set(r.names).size).toBe(r.names.length);
    for (let i = 1; i < r.stops.length; i++) expect(r.stops[i].position).toBeGreaterThan(r.stops[i - 1].position);
    for (let i = 1; i < r.stops.length; i++) {
      expect(modeOf(r.legs, r.stops[i - 1], r.stops[i]), `${r.names[i - 1]} -> ${r.names[i]}`).toBeDefined();
    }
    // Start/End relative order survives: End is still after Start.
    expect(r.names.indexOf("End")).toBeGreaterThan(r.names.indexOf("Start"));
  });

  it("stays ordered after many inserts at the same spot (position renumbering)", async () => {
    const t = await createTrip({ origin: "A", destination: "B" });
    const { stops } = await route(t.tripId, t.token);
    // Each insert halves the gap after A, so positions eventually need renumbering.
    for (let i = 0; i < 40; i++) {
      expect((await addStop(t.tripId, t.token, { name: `S${i}`, afterStopId: stops[0].id })).status).toBe(200);
    }
    const r = await route(t.tripId, t.token);
    expect(r.names[0]).toBe("A");
    expect(r.names[1]).toBe("S39");
    expect(r.names.at(-1)).toBe("B");
    expect(new Set(r.stops.map((s) => s.position)).size).toBe(r.stops.length);
  });

  it("changes a leg's travel mode and persists it", async () => {
    const t = await createTrip({ mode: "car" });
    const { stops } = await route(t.tripId, t.token);
    expect((await setLeg(t.tripId, t.token, stops[0], stops[1], "flight")).status).toBe(200);
    expect(modeOf((await route(t.tripId, t.token)).legs, stops[0], stops[1])).toBe("flight");
    expect((await setLeg(t.tripId, t.token, stops[0], stops[1], "teleport")).status).toBe(400);
    expect(modeOf((await route(t.tripId, t.token)).legs, stops[0], stops[1])).toBe("flight");
  });

  it("reorders a stop and relinks its neighbours", async () => {
    const t = await createTrip({ origin: "A", destination: "C", mode: "train" });
    const { stops } = await route(t.tripId, t.token);
    const b = await addStop(t.tripId, t.token, { name: "B", afterStopId: stops[0].id });
    const moved = await call(patchStopRoute, {
      params: { id: t.tripId, sid: b.data.id },
      token: t.token,
      method: "PATCH",
      body: { moveAfter: stops[1].id },
    });
    expect(moved.status).toBe(200);
    const r = await route(t.tripId, t.token);
    expect(r.names).toEqual(["A", "C", "B"]);
    expect(modeOf(r.legs, r.stops[0], r.stops[1])).toBe("train");
    expect(modeOf(r.legs, r.stops[1], r.stops[2])).toBeDefined();
  });

  it("edits stop details and rejects a stale version with 409", async () => {
    const t = await createTrip();
    const { stops } = await route(t.tripId, t.token);
    const target = stops[1];
    const patch = (body: Record<string, unknown>) =>
      call(patchStopRoute, { params: { id: t.tripId, sid: target.id }, token: t.token, method: "PATCH", body });
    const arriveAt = "2026-01-02T05:00:00.000Z";
    expect((await patch({ notes: "Lake view", stayMinutes: 120, arriveAt, version: target.version })).status).toBe(200);
    const updated = (await route(t.tripId, t.token)).stops[1];
    expect(updated).toMatchObject({ notes: "Lake view", stayMinutes: 120, arriveAt, version: target.version + 1 });
    const stale = await patch({ notes: "Overwrite", version: target.version });
    expect(stale.status).toBe(409);
    expect((await route(t.tripId, t.token)).stops[1].notes).toBe("Lake view");
    expect((await patch({ stayMinutes: -5 })).status).toBe(400);
  });

  it("deletes a middle stop and joins its neighbours, but keeps at least two stops", async () => {
    const t = await createTrip({ origin: "A", destination: "C", mode: "bus" });
    const { stops } = await route(t.tripId, t.token);
    const b = await addStop(t.tripId, t.token, { name: "B", afterStopId: stops[0].id });
    const del = (sid: string) => call(deleteStopRoute, { params: { id: t.tripId, sid }, token: t.token, method: "DELETE" });
    expect((await del(b.data.id)).status).toBe(200);
    const r = await route(t.tripId, t.token);
    expect(r.names).toEqual(["A", "C"]);
    expect(modeOf(r.legs, r.stops[0], r.stops[1])).toBe("bus");
    expect((await del(r.stops[0].id)).status).toBe(400);
    expect((await del(b.data.id)).status).toBe(404);
  });

  it("rejects an insert after a stop that no longer exists with 409", async () => {
    const t = await createTrip();
    const other = await createTrip();
    const foreign = (await route(other.tripId, other.token)).stops[0];
    const res = await addStop(t.tripId, t.token, { name: "X", afterStopId: foreign.id });
    expect(res.status).toBe(409);
  });

  it("rejects a stop without a name with 400", async () => {
    const t = await createTrip();
    const res = await addStop(t.tripId, t.token, { name: "" });
    expect(res.status).toBe(400);
    expect(res.data).toHaveProperty("error");
  });
});
