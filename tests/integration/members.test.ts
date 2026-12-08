import { describe, expect, inject, it, vi } from "vitest";
import { POST as addMemberRoute } from "@/app/api/trips/[id]/members/route";
import { DELETE as removeMemberRoute } from "@/app/api/trips/[id]/members/[mid]/route";
import { POST as summariesRoute } from "@/app/api/summaries/route";
import { POST as suggestRoute } from "@/app/api/trips/[id]/suggest/route";
import { call, createTrip, expenseBody, join, postExpense, state } from "./api";

interface SummaryItem {
  tripId: string;
  name?: string;
  myNet?: number;
  members?: { name: string }[];
  error?: string;
}

describe.skipIf(!inject("dbReady"))("members, summaries and suggestions API", () => {
  describe("removing members", () => {
    it("an admin can remove someone with no expenses, but not someone with expenses or themselves", async () => {
      const t = await createTrip();
      const riya = await join(t.joinCode, "Riya");
      const ghost = await call<{ memberId: string }>(addMemberRoute, { params: { id: t.tripId }, token: t.token, body: { name: "Ghost" } });
      await postExpense(t.tripId, t.token, expenseBody(t.memberId, [t.memberId, riya.memberId]));
      const remove = (token: string, mid: string) => call(removeMemberRoute, { params: { id: t.tripId, mid }, token, method: "DELETE" });

      expect((await remove(riya.token, ghost.data.memberId)).status).toBe(403);
      expect((await remove(t.token, riya.memberId)).status).toBe(409);
      expect((await remove(t.token, t.memberId)).status).toBe(400);
      expect((await remove(t.token, ghost.data.memberId)).status).toBe(200);
      expect((await state(t.tripId, t.token)).members.map((m) => m.name)).toEqual(["Aman", "Riya"]);
    });

    it("an admin can add someone with an explicit join time and duplicate names are refused", async () => {
      const t = await createTrip();
      const joinedAt = new Date(Date.now() - 3600_000).toISOString();
      const added = await call<{ memberId: string }>(addMemberRoute, {
        params: { id: t.tripId },
        token: t.token,
        body: { name: "Karan", joinedAt },
      });
      expect(added.status).toBe(200);
      const karan = (await state(t.tripId, t.token)).members.find((m) => m.id === added.data.memberId);
      expect(karan).toMatchObject({ name: "Karan", role: "member", claimed: false, joinedAt });
      expect((await call(addMemberRoute, { params: { id: t.tripId }, token: t.token, body: { name: "KARAN" } })).status).toBe(409);
    });
  });

  describe("trip summaries for the home screen", () => {
    it("returns each trip's headline numbers and a quiet error for a bad token, in request order", async () => {
      const a = await createTrip({ name: "Goa" });
      const riya = await join(a.joinCode, "Riya");
      await postExpense(a.tripId, a.token, expenseBody(a.memberId, [a.memberId, riya.memberId], { amount: 10000 }));
      const b = await createTrip({ name: "Leh" });
      const res = await call<{ trips: SummaryItem[] }>(summariesRoute, {
        body: {
          items: [
            { tripId: a.tripId, token: riya.token },
            { tripId: b.tripId, token: "wrong-token" },
            { tripId: b.tripId, token: b.token },
          ],
        },
      });
      expect(res.status).toBe(200);
      const [goa, bad, leh] = res.data.trips;
      expect(goa).toMatchObject({ tripId: a.tripId, name: "Goa", myNet: -5000 });
      expect(goa.members?.map((m) => m.name)).toEqual(["Aman", "Riya"]);
      expect(bad).toEqual({ tripId: b.tripId, error: expect.any(String) });
      expect(leh).toMatchObject({ name: "Leh", myNet: 0 });
    });

    it("rejects more than 30 items with 400", async () => {
      const items = Array.from({ length: 31 }, () => ({ tripId: "t_aaaaaaaaaaaa", token: "x" }));
      expect((await call(summariesRoute, { body: { items } })).status).toBe(400);
    });
  });

  describe("stop suggestions", () => {
    it("falls back to the built-in guide without an AI key and caches the result on the stop", async () => {
      vi.stubEnv("GEMINI_API_KEY", "");
      try {
        const t = await createTrip({ origin: "Delhi", destination: "Jaipur, Rajasthan" });
        const { stops } = await state(t.tripId, t.token);
        const res = await call<{ source: string; summary: string; places: string[] }>(suggestRoute, {
          params: { id: t.tripId },
          token: t.token,
          body: { stopId: stops[1].id },
        });
        expect(res.status).toBe(200);
        expect(res.data.source).toBe("guide");
        expect(res.data.places.length).toBeGreaterThan(0);
        const again = await call(suggestRoute, { params: { id: t.tripId }, token: t.token, body: { stopId: stops[1].id } });
        expect(again.data).toEqual(res.data);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("returns 503 for an unknown place without an AI key, 401 for strangers and 404 for a missing stop", async () => {
      vi.stubEnv("GEMINI_API_KEY", "");
      try {
        const t = await createTrip({ origin: "Nowhere Village", destination: "Elsewhere Town" });
        const { stops } = await state(t.tripId, t.token);
        const ask = (token: string, stopId: string) => call(suggestRoute, { params: { id: t.tripId }, token, body: { stopId } });
        const unknown = await ask(t.token, stops[0].id);
        expect(unknown.status).toBe(503);
        expect(unknown.data.error).toEqual(expect.any(String));
        expect((await ask("wrong-token", stops[0].id)).status).toBe(401);
        expect((await ask(t.token, "s_doesNotExist1")).status).toBe(404);
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });
});
