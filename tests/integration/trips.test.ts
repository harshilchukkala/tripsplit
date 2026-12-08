import { describe, expect, inject, it } from "vitest";
import { POST as createTripRoute } from "@/app/api/trips/route";
import { DELETE as deleteTripRoute, GET as getTripRoute, PATCH as patchTripRoute } from "@/app/api/trips/[id]/route";
import { GET as revRoute } from "@/app/api/trips/[id]/rev/route";
import { GET as previewRoute, POST as joinRoute } from "@/app/api/join/[code]/route";
import { POST as addMemberRoute } from "@/app/api/trips/[id]/members/route";
import { PATCH as patchMemberRoute } from "@/app/api/trips/[id]/members/[mid]/route";
import { POST as demoRoute } from "@/app/api/demo/route";
import { POST as addStopRoute } from "@/app/api/trips/[id]/stops/route";
import { PUT as setLegRoute } from "@/app/api/trips/[id]/legs/route";
import { POST as addPaymentRoute } from "@/app/api/trips/[id]/payments/route";
import type { TripState } from "@/lib/types";
import { call, createTrip, expenseBody, join, postExpense, state, tripDates, TZ } from "./api";

interface Preview {
  trip: { id: string; name: string; status: string; timezone: string };
  members: { id: string; name: string; claimed: boolean }[];
}

describe.skipIf(!inject("dbReady"))("trips API", () => {
  describe("create", () => {
    it("creates a trip with the creator as admin and an origin -> destination route", async () => {
      const t = await createTrip({ name: "Goa", origin: "Mumbai", destination: "Goa", mode: "train", currency: "inr" });
      expect(t.token).toEqual(expect.any(String));
      expect(t.joinCode).toMatch(/^[A-Z0-9]{6}$/);
      const s = await state(t.tripId, t.token);
      expect(s.trip).toMatchObject({ name: "Goa", currency: "INR", timezone: TZ, status: "active", startDate: tripDates().start });
      expect(s.me).toMatchObject({ id: t.memberId, name: "Aman", role: "admin" });
      expect(s.stops.map((x) => x.name)).toEqual(["Mumbai", "Goa"]);
      expect(s.legs).toEqual([expect.objectContaining({ fromStopId: s.stops[0].id, toStopId: s.stops[1].id, mode: "train" })]);
    });

    it.each([
      ["missing fields", {}],
      ["an empty name", { name: " ", origin: "A", destination: "B", startDate: "2026-01-01", endDate: "2026-01-02", creatorName: "X" }],
      ["a malformed date", { name: "T", origin: "A", destination: "B", startDate: "01/01/2026", endDate: "2026-01-02", creatorName: "X" }],
      ["end before start", { name: "T", origin: "A", destination: "B", startDate: "2026-01-05", endDate: "2026-01-02", creatorName: "X" }],
      [
        "a bad currency",
        { name: "T", origin: "A", destination: "B", startDate: "2026-01-01", endDate: "2026-01-02", creatorName: "X", currency: "RUPEES" },
      ],
      [
        "an unknown time zone",
        {
          name: "T",
          origin: "A",
          destination: "B",
          startDate: "2026-01-01",
          endDate: "2026-01-02",
          creatorName: "X",
          timezone: "Mars/Base",
        },
      ],
      [
        "an unknown travel mode",
        { name: "T", origin: "A", destination: "B", startDate: "2026-01-01", endDate: "2026-01-02", creatorName: "X", mode: "teleport" },
      ],
    ])("rejects %s with 400 and an error message", async (_label, body) => {
      const res = await call(createTripRoute, { body });
      expect(res.status).toBe(400);
      expect(res.data.error).toEqual(expect.any(String));
      expect(res.data.error.length).toBeGreaterThan(0);
    });

    it("rejects malformed JSON with 400", async () => {
      const res = await call(createTripRoute, { rawBody: "{not json" });
      expect(res.status).toBe(400);
      expect(res.data.error).toMatch(/json/i);
    });

    it("rejects an oversized body with 413 before parsing it", async () => {
      const { start, end } = tripDates();
      const huge = {
        name: "T",
        origin: "A",
        destination: "B",
        startDate: start,
        endDate: end,
        creatorName: "X",
        description: "x".repeat(200_000),
      };
      const res = await call(createTripRoute, { body: huge });
      expect(res.status).toBe(413);
      expect(res.data.error).toEqual(expect.any(String));
    });
  });

  describe("authentication", () => {
    it("returns 401 without a token, with a wrong token, or with another trip's token", async () => {
      const a = await createTrip();
      const b = await createTrip();
      expect((await call(getTripRoute, { params: { id: a.tripId } })).status).toBe(401);
      expect((await call(getTripRoute, { params: { id: a.tripId }, token: "not-a-real-token" })).status).toBe(401);
      expect((await call(getTripRoute, { params: { id: a.tripId }, token: b.token })).status).toBe(401);
      expect((await call(revRoute, { params: { id: a.tripId }, token: "nope" })).status).toBe(401);
      const write = await postExpense(a.tripId, "nope", expenseBody(a.memberId, [a.memberId]));
      expect(write.status).toBe(401);
      expect(write.data.error).toEqual(expect.any(String));
    });

    it("returns 404 for a trip that does not exist", async () => {
      const a = await createTrip();
      const res = await call(getTripRoute, { params: { id: "t_doesNotExist1" }, token: a.token });
      expect(res.status).toBe(404);
    });

    it("never exposes member tokens in the trip state", async () => {
      const a = await createTrip();
      await join(a.joinCode, "Riya");
      const raw = JSON.stringify(await state(a.tripId, a.token));
      expect(raw).not.toContain(a.token);
      expect(raw).not.toMatch(/"token(_hash|Hash)?"/);
    });

    it("bumps rev on every change so clients know to refetch", async () => {
      const a = await createTrip();
      const before = await call<{ rev: number; status: string }>(revRoute, { params: { id: a.tripId }, token: a.token });
      expect(before.status).toBe(200);
      await postExpense(a.tripId, a.token, expenseBody(a.memberId, [a.memberId]));
      const after = await call<{ rev: number; status: string }>(revRoute, { params: { id: a.tripId }, token: a.token });
      expect(after.data.rev).toBeGreaterThan(before.data.rev);
      expect(after.data.status).toBe("active");
    });
  });

  describe("join by code", () => {
    it("previews the trip without leaking secrets and accepts a lower-case code", async () => {
      const a = await createTrip({ name: "Leh Ladakh" });
      const res = await call<Preview>(previewRoute, { params: { code: a.joinCode.toLowerCase() } });
      expect(res.status).toBe(200);
      expect(res.data.trip).toMatchObject({ id: a.tripId, name: "Leh Ladakh", status: "active" });
      expect(res.data.members).toEqual([expect.objectContaining({ id: a.memberId, name: "Aman", claimed: true })]);
      expect(JSON.stringify(res.data)).not.toContain(a.token);
    });

    it("returns 404 for an unknown code", async () => {
      expect((await call(previewRoute, { params: { code: "ZZZZZZ" } })).status).toBe(404);
      expect((await call(joinRoute, { params: { code: "ZZZZZZ" }, body: { name: "X" } })).status).toBe(404);
    });

    it("joins as a new member with a recorded mid-trip join time", async () => {
      const a = await createTrip();
      const before = Date.now();
      const neha = await join(a.joinCode, "Neha");
      expect(neha.tripId).toBe(a.tripId);
      const s = await state(a.tripId, neha.token);
      expect(s.me).toMatchObject({ id: neha.memberId, name: "Neha", role: "member", claimed: true });
      // The trip started three days ago, so the join time is "now", not day 1.
      expect(Date.parse(s.me?.joinedAt ?? "")).toBeGreaterThanOrEqual(before - 1000);
    });

    it("refuses a duplicate name (case-insensitive) with 409", async () => {
      const a = await createTrip();
      await join(a.joinCode, "Riya");
      const res = await call(joinRoute, { params: { code: a.joinCode }, body: { name: "riya" } });
      expect(res.status).toBe(409);
      expect(res.data.error).toMatch(/already/i);
    });

    it("lets someone claim a placeholder the admin added, exactly once", async () => {
      const a = await createTrip();
      const added = await call<{ memberId: string }>(addMemberRoute, { params: { id: a.tripId }, token: a.token, body: { name: "Karan" } });
      expect(added.status).toBe(200);
      const preview = await call<Preview>(previewRoute, { params: { code: a.joinCode } });
      expect(preview.data.members.find((m) => m.id === added.data.memberId)).toMatchObject({ name: "Karan", claimed: false });

      const claim = await call<{ memberId: string; token: string }>(joinRoute, {
        params: { code: a.joinCode },
        body: { claimMemberId: added.data.memberId },
      });
      expect(claim.status).toBe(200);
      expect(claim.data.memberId).toBe(added.data.memberId);
      expect((await state(a.tripId, claim.data.token)).me?.name).toBe("Karan");

      const again = await call(joinRoute, { params: { code: a.joinCode }, body: { claimMemberId: added.data.memberId } });
      expect(again.status).toBe(409);
    });

    it("rejects an empty name with 400", async () => {
      const a = await createTrip();
      const res = await call(joinRoute, { params: { code: a.joinCode }, body: { name: "" } });
      expect(res.status).toBe(400);
      expect(res.data.error).toEqual(expect.any(String));
    });
  });

  describe("roles", () => {
    it("only an admin can close the trip, add people or delete the trip", async () => {
      const a = await createTrip();
      const riya = await join(a.joinCode, "Riya");
      const close = await call(patchTripRoute, {
        params: { id: a.tripId },
        token: riya.token,
        method: "PATCH",
        body: { status: "closed" },
      });
      expect(close.status).toBe(403);
      expect(close.data.error).toMatch(/admin/i);
      expect((await call(addMemberRoute, { params: { id: a.tripId }, token: riya.token, body: { name: "Ghost" } })).status).toBe(403);
      expect((await call(deleteTripRoute, { params: { id: a.tripId }, token: riya.token, method: "DELETE" })).status).toBe(403);
      expect((await state(a.tripId, a.token)).trip.status).toBe("active");
    });

    it("a member cannot change roles, even their own", async () => {
      const a = await createTrip();
      const riya = await join(a.joinCode, "Riya");
      const karan = await join(a.joinCode, "Karan");
      const patch = (token: string, mid: string, body: unknown) =>
        call(patchMemberRoute, { params: { id: a.tripId, mid }, token, method: "PATCH", body });
      expect((await patch(riya.token, riya.memberId, { role: "admin" })).status).toBe(403);
      expect((await patch(riya.token, karan.memberId, { role: "admin" })).status).toBe(403);
      expect((await patch(riya.token, a.memberId, { role: "member" })).status).toBe(403);
      expect((await patch(riya.token, karan.memberId, { name: "K" })).status).toBe(403);
      // ...but may rename themselves.
      expect((await patch(riya.token, riya.memberId, { name: "Riya S" })).status).toBe(200);
    });

    it("an admin can promote a member, and the last admin cannot be demoted", async () => {
      const a = await createTrip();
      const riya = await join(a.joinCode, "Riya");
      const patch = (token: string, mid: string, body: unknown) =>
        call(patchMemberRoute, { params: { id: a.tripId, mid }, token, method: "PATCH", body });
      expect((await patch(a.token, a.memberId, { role: "member" })).status).toBe(400);
      expect((await patch(a.token, riya.memberId, { role: "admin" })).status).toBe(200);
      expect((await state(a.tripId, riya.token)).me?.role).toBe("admin");
      expect((await patch(riya.token, a.memberId, { role: "member" })).status).toBe(200);
      expect((await state(a.tripId, a.token)).me?.role).toBe("member");
    });

    it("an admin can delete the trip", async () => {
      const a = await createTrip();
      expect((await call(deleteTripRoute, { params: { id: a.tripId }, token: a.token, method: "DELETE" })).status).toBe(200);
      expect((await call(getTripRoute, { params: { id: a.tripId }, token: a.token })).status).toBe(404);
    });
  });

  describe("closed trips", () => {
    it("block edits and joins but still allow settle-up payments, until reopened", async () => {
      const a = await createTrip();
      const riya = await join(a.joinCode, "Riya");
      const s = await state(a.tripId, a.token);
      const closed = await call<TripState>(patchTripRoute, {
        params: { id: a.tripId },
        token: a.token,
        method: "PATCH",
        body: { status: "closed" },
      });
      expect(closed.status).toBe(200);
      expect(closed.data.trip.status).toBe("closed");
      expect(closed.data.trip.closedAt).toEqual(expect.any(String));

      const expense = await postExpense(a.tripId, a.token, expenseBody(a.memberId, [a.memberId, riya.memberId]));
      expect(expense.status).toBe(409);
      expect(expense.data.error).toMatch(/closed/i);
      expect((await call(addStopRoute, { params: { id: a.tripId }, token: a.token, body: { name: "Ajmer" } })).status).toBe(409);
      const leg = { fromStopId: s.stops[0].id, toStopId: s.stops[1].id, mode: "bus" };
      expect((await call(setLegRoute, { params: { id: a.tripId }, token: a.token, method: "PUT", body: leg })).status).toBe(409);
      expect(
        (await call(patchTripRoute, { params: { id: a.tripId }, token: a.token, method: "PATCH", body: { name: "Renamed" } })).status,
      ).toBe(409);
      expect((await call(joinRoute, { params: { code: a.joinCode }, body: { name: "Late" } })).status).toBe(409);

      const pay = await call<{ id: string }>(addPaymentRoute, {
        params: { id: a.tripId },
        token: riya.token,
        body: { fromId: riya.memberId, toId: a.memberId, amount: 5000 },
      });
      expect(pay.status).toBe(200);
      expect(pay.data.id).toEqual(expect.any(String));

      const reopened = await call<TripState>(patchTripRoute, {
        params: { id: a.tripId },
        token: a.token,
        method: "PATCH",
        body: { status: "active" },
      });
      expect(reopened.status).toBe(200);
      expect(reopened.data.trip).toMatchObject({ status: "active", closedAt: null });
      expect((await postExpense(a.tripId, a.token, expenseBody(a.memberId, [a.memberId, riya.memberId]))).status).toBe(200);
    });
  });

  describe("settings", () => {
    it("updates trip settings and validates them", async () => {
      const a = await createTrip();
      const ok = await call<TripState>(patchTripRoute, {
        params: { id: a.tripId },
        token: a.token,
        method: "PATCH",
        body: { name: "Renamed", budget: 500000 },
      });
      expect(ok.status).toBe(200);
      expect(ok.data.trip).toMatchObject({ name: "Renamed", budget: 500000 });
      const bad = await call(patchTripRoute, {
        params: { id: a.tripId },
        token: a.token,
        method: "PATCH",
        body: { endDate: "2000-01-01" },
      });
      expect(bad.status).toBe(400);
    });

    it("refuses to change the base currency once expenses exist", async () => {
      const a = await createTrip();
      expect((await postExpense(a.tripId, a.token, expenseBody(a.memberId, [a.memberId]))).status).toBe(200);
      const res = await call(patchTripRoute, { params: { id: a.tripId }, token: a.token, method: "PATCH", body: { currency: "USD" } });
      expect(res.status).toBe(409);
    });
  });

  describe("demo sandbox", () => {
    it("creates a fresh sample trip with four members and their tokens", async () => {
      const res = await call<{ tripId: string; members: { memberId: string; name: string; token: string; role: string }[] }>(demoRoute, {
        method: "POST",
      });
      expect(res.status).toBe(200);
      expect(res.data.members.map((m) => m.name)).toEqual(["Aman", "Riya", "Karan", "Neha"]);
      expect(res.data.members.filter((m) => m.role === "admin").map((m) => m.name)).toEqual(["Aman"]);

      const neha = res.data.members[3];
      const s = await state(res.data.tripId, neha.token);
      expect(s.trip.isDemo).toBe(true);
      expect(s.me?.name).toBe("Neha");
      expect(s.members).toHaveLength(4);
      expect(s.stops.length).toBeGreaterThanOrEqual(5);
      expect(s.expenses.length).toBeGreaterThan(0);
      // Neha joined on day 4, so she is not in any earlier expense.
      const nehaJoined = Date.parse(s.me?.joinedAt ?? "");
      for (const e of s.expenses.filter((x) => Date.parse(x.occurredAt) < nehaJoined)) {
        expect(e.splits.map((x) => x.memberId)).not.toContain(neha.memberId);
      }

      const second = await call<{ tripId: string }>(demoRoute, { method: "POST" });
      expect(second.data.tripId).not.toBe(res.data.tripId);
    });
  });
});
