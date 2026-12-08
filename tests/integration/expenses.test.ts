import { describe, expect, inject, it } from "vitest";
import { DELETE as deleteExpenseRoute, PUT as putExpenseRoute } from "@/app/api/trips/[id]/expenses/[eid]/route";
import { POST as addMemberRoute } from "@/app/api/trips/[id]/members/route";
import { PATCH as patchMemberRoute } from "@/app/api/trips/[id]/members/[mid]/route";
import { POST as addPaymentRoute } from "@/app/api/trips/[id]/payments/route";
import { POST as joinRoute } from "@/app/api/join/[code]/route";
import { DELETE as deletePaymentRoute } from "@/app/api/trips/[id]/payments/[pid]/route";
import { defaultParticipants } from "@/lib/money/eligibility";
import { summarize } from "@/lib/money/summary";
import type { Expense } from "@/lib/types";
import { call, createTrip, expenseBody, join, nets, onDay, postExpense, state, TZ, type CreatedTrip, type Joined } from "./api";

/** A trip with Aman (admin, creator) plus Riya and Karan who joined before the trip started. */
async function threePeople(): Promise<{ trip: CreatedTrip; aman: string; riya: Joined; karan: Joined }> {
  const trip = await createTrip();
  // Added by the admin with day-1 join times, then claimed, so all three are active from the start.
  const riya = await addAndClaim(trip, "Riya");
  const karan = await addAndClaim(trip, "Karan");
  return { trip, aman: trip.memberId, riya, karan };
}

async function addAndClaim(trip: CreatedTrip, name: string): Promise<Joined> {
  const added = await call<{ memberId: string }>(addMemberRoute, {
    params: { id: trip.tripId },
    token: trip.token,
    body: { name, joinedAt: onDay(1, "00:00") },
  });
  if (added.status !== 200) throw new Error(`add member failed: ${JSON.stringify(added.data)}`);
  const claim = await call<Joined>(joinRoute, { params: { code: trip.joinCode }, body: { claimMemberId: added.data.memberId } });
  if (claim.status !== 200) throw new Error(`claim failed: ${JSON.stringify(claim.data)}`);
  return claim.data;
}

async function expenseById(tripId: string, token: string, id: string): Promise<Expense> {
  const found = (await state(tripId, token)).expenses.find((e) => e.id === id);
  if (!found) throw new Error(`expense ${id} not found`);
  return found;
}

describe.skipIf(!inject("dbReady"))("expenses API", () => {
  describe("late joiners", () => {
    it("are not active (or charged) for expenses before they joined", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const neha = await join(trip.joinCode, "Neha");
      const s = await state(trip.tripId, trip.token);
      const day1 = onDay(1, "20:00");
      // The UI's default participants for a day-1 expense leave Neha out.
      const defaults = defaultParticipants(s.members, day1).map((m) => m.id);
      expect(defaults).toEqual([aman, riya.memberId, karan.memberId]);

      expect((await postExpense(trip.tripId, trip.token, expenseBody(aman, defaults, { occurredAt: day1, amount: 90000 }))).status).toBe(
        200,
      );
      const n = await nets(trip.tripId, trip.token);
      expect(n[neha.memberId]).toBe(0);
      expect(n[aman]).toBe(60000);
    });

    it("cannot be included by a regular member (403)", async () => {
      const { trip, aman, riya } = await threePeople();
      const neha = await join(trip.joinCode, "Neha");
      const res = await postExpense(
        trip.tripId,
        riya.token,
        expenseBody(riya.memberId, [aman, riya.memberId, neha.memberId], { occurredAt: onDay(1) }),
      );
      expect(res.status).toBe(403);
      expect(res.data.error).toMatch(/Neha joined after this expense/);
      expect(res.data.error).toMatch(/admin/i);
      expect((await state(trip.tripId, trip.token)).expenses).toHaveLength(0);
    });

    it("can be included explicitly by an admin, and a member may then edit that expense", async () => {
      const { trip, aman, riya } = await threePeople();
      const neha = await join(trip.joinCode, "Neha");
      const res = await postExpense(
        trip.tripId,
        trip.token,
        expenseBody(aman, [aman, riya.memberId, neha.memberId], { occurredAt: onDay(1), amount: 30000 }),
      );
      expect(res.status).toBe(200);
      expect((await nets(trip.tripId, trip.token))[neha.memberId]).toBe(-10000);

      // Riya edits the title; Neha was already in the split, so the override stays valid.
      const edit = await call(putExpenseRoute, {
        params: { id: trip.tripId, eid: res.data.id },
        token: riya.token,
        method: "PUT",
        body: expenseBody(aman, [aman, riya.memberId, neha.memberId], { occurredAt: onDay(1), amount: 30000, title: "Lunch", version: 1 }),
      });
      expect(edit.status).toBe(200);
    });

    it("are charged for expenses after they joined", async () => {
      const { trip, aman, riya } = await threePeople();
      const neha = await join(trip.joinCode, "Neha");
      const later = new Date(Date.now() + 60_000).toISOString();
      const res = await postExpense(
        trip.tripId,
        riya.token,
        expenseBody(riya.memberId, [aman, riya.memberId, neha.memberId], { occurredAt: later, amount: 30000 }),
      );
      expect(res.status).toBe(200);
      expect((await nets(trip.tripId, trip.token))[neha.memberId]).toBe(-10000);
    });
  });

  describe("early leavers", () => {
    it("are excluded after they leave; only an admin can include them", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const leave = await call(patchMemberRoute, {
        params: { id: trip.tripId, mid: karan.memberId },
        token: trip.token,
        method: "PATCH",
        body: { leftAt: onDay(2, "12:00") },
      });
      expect(leave.status).toBe(200);
      const s = await state(trip.tripId, trip.token);
      expect(s.members.find((m) => m.id === karan.memberId)?.leftAt).toBe(onDay(2, "12:00"));
      expect(defaultParticipants(s.members, onDay(3)).map((m) => m.id)).toEqual([aman, riya.memberId]);

      const everyone = [aman, riya.memberId, karan.memberId];
      const byMember = await postExpense(trip.tripId, riya.token, expenseBody(riya.memberId, everyone, { occurredAt: onDay(3) }));
      expect(byMember.status).toBe(403);
      expect(byMember.data.error).toMatch(/Karan had left before this expense/);
      // Before leaving, Karan is a normal participant.
      expect((await postExpense(trip.tripId, riya.token, expenseBody(riya.memberId, everyone, { occurredAt: onDay(1) }))).status).toBe(200);
      expect((await postExpense(trip.tripId, trip.token, expenseBody(aman, everyone, { occurredAt: onDay(3) }))).status).toBe(200);
    });

    it("a member may mark themselves as left, but not before they joined", async () => {
      const { trip, karan } = await threePeople();
      const patch = (body: unknown) =>
        call(patchMemberRoute, { params: { id: trip.tripId, mid: karan.memberId }, token: karan.token, method: "PATCH", body });
      expect((await patch({ leftAt: "2000-01-01T00:00:00Z" })).status).toBe(400);
      expect((await patch({ leftAt: new Date().toISOString() })).status).toBe(200);
      expect((await state(trip.tripId, karan.token)).me?.leftAt).toEqual(expect.any(String));
    });
  });

  describe("splits", () => {
    it("split among some people leaves everyone else untouched", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, riya.memberId], { amount: 90000 }));
      expect(await nets(trip.tripId, trip.token)).toEqual({ [aman]: 45000, [riya.memberId]: -45000, [karan.memberId]: 0 });
    });

    it("the payer's own share is not owed back to them; a payer outside the split is owed everything", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, riya.memberId, karan.memberId], { amount: 30000 }));
      await postExpense(trip.tripId, riya.token, expenseBody(riya.memberId, [aman, karan.memberId], { amount: 10000 }));
      expect(await nets(trip.tripId, trip.token)).toEqual({
        [aman]: 20000 - 5000,
        [riya.memberId]: -10000 + 10000,
        [karan.memberId]: -10000 - 5000,
      });
    });

    it("uneven amounts round so shares sum exactly, deterministically in join order", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const everyone = [karan.memberId, aman, riya.memberId]; // order sent does not matter
      const res = await postExpense(trip.tripId, trip.token, expenseBody(aman, everyone, { amount: 10000 }));
      const e = await expenseById(trip.tripId, trip.token, res.data.id);
      expect(e.splits.map((s) => [s.memberId, s.share])).toEqual([
        [aman, 3334],
        [riya.memberId, 3333],
        [karan.memberId, 3333],
      ]);
      expect(e.splits.reduce((a, s) => a + s.share, 0)).toBe(10000);
    });

    it("percent, shares and exact splits all sum to the expense", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const ids = [aman, riya.memberId, karan.memberId];
      const bodies = [
        expenseBody(aman, [], {
          amount: 100001,
          splitType: "percent",
          splits: ids.map((memberId, i) => ({ memberId, weight: [33.33, 33.33, 33.34][i] })),
        }),
        expenseBody(aman, [], { amount: 100, splitType: "shares", splits: ids.map((memberId, i) => ({ memberId, weight: [1, 2, 0][i] })) }),
        expenseBody(aman, [], {
          amount: 1000,
          splitType: "exact",
          splits: ids.map((memberId, i) => ({ memberId, weight: [500, 499, 1][i] })),
        }),
      ];
      for (const body of bodies) {
        const res = await postExpense(trip.tripId, trip.token, body);
        expect(res.status).toBe(200);
        const e = await expenseById(trip.tripId, trip.token, res.data.id);
        expect(e.splits.reduce((a, s) => a + s.share, 0)).toBe(e.baseAmount);
      }
      const shares = await expenseById(trip.tripId, trip.token, (await postExpense(trip.tripId, trip.token, bodies[1])).data.id);
      expect(shares.splits.map((s) => s.share)).toEqual([33, 67]);
    });

    it("converts a foreign-currency expense to the base currency and splits the converted amount exactly", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const res = await postExpense(
        trip.tripId,
        trip.token,
        expenseBody(aman, [aman, riya.memberId, karan.memberId], { amount: 1001, currency: "USD", fxRate: 83.3333 }),
      );
      expect(res.status).toBe(200);
      const e = await expenseById(trip.tripId, trip.token, res.data.id);
      expect(e).toMatchObject({ currency: "USD", amount: 1001, fxRate: 83.3333, baseAmount: 83417 });
      expect(e.splits.reduce((a, s) => a + s.share, 0)).toBe(83417);
    });

    it("circular debts cancel out: no transfers needed", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      await postExpense(trip.tripId, riya.token, expenseBody(riya.memberId, [aman], { amount: 50000 }));
      await postExpense(trip.tripId, karan.token, expenseBody(karan.memberId, [riya.memberId], { amount: 50000 }));
      await postExpense(trip.tripId, trip.token, expenseBody(aman, [karan.memberId], { amount: 50000 }));
      const s = await state(trip.tripId, trip.token);
      const summary = summarize(s.members, s.expenses, s.payments, s.trip.startDate, TZ);
      expect(summary.total).toBe(150000);
      expect(summary.perPerson.every((p) => p.net === 0)).toBe(true);
      expect(summary.settlement).toEqual([]);
    });
  });

  describe("validation", () => {
    it.each<[string, (ids: { aman: string; riya: string }) => Record<string, unknown>]>([
      ["a negative amount", () => ({ amount: -500 })],
      ["a zero amount", () => ({ amount: 0 })],
      ["a fractional minor amount", () => ({ amount: 10.5 })],
      ["an empty title", () => ({ title: "  " })],
      ["an unknown category", () => ({ category: "bribes" })],
      ["an unknown split type", () => ({ splitType: "thirds" })],
      ["no participants", () => ({ splits: [] })],
      ["an invalid date", () => ({ occurredAt: "yesterday-ish" })],
      ["a foreign currency without a rate", () => ({ currency: "USD" })],
      [
        "percentages that do not add to 100",
        ({ aman, riya }) => ({
          splitType: "percent",
          splits: [
            { memberId: aman, weight: 10 },
            { memberId: riya, weight: 20 },
          ],
        }),
      ],
      [
        "exact amounts that do not add up",
        ({ aman, riya }) => ({
          amount: 1000,
          splitType: "exact",
          splits: [
            { memberId: aman, weight: 400 },
            { memberId: riya, weight: 400 },
          ],
        }),
      ],
    ])("rejects %s with 400 and an error message", async (_label, overrides) => {
      const { trip, aman, riya } = await threePeople();
      const res = await postExpense(
        trip.tripId,
        trip.token,
        expenseBody(aman, [aman, riya.memberId], overrides({ aman, riya: riya.memberId })),
      );
      expect(res.status).toBe(400);
      expect(res.data.error).toEqual(expect.any(String));
    });

    it("rejects a payer or participant from another trip with 400", async () => {
      const { trip, aman } = await threePeople();
      const other = await createTrip();
      expect((await postExpense(trip.tripId, trip.token, expenseBody(other.memberId, [aman]))).status).toBe(400);
      expect((await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, other.memberId]))).status).toBe(400);
    });

    it("rejects the same person twice in a split with 400", async () => {
      const { trip, aman } = await threePeople();
      const res = await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, aman]));
      expect(res.status).toBe(400);
    });
  });

  describe("concurrent edits", () => {
    it("two people saving the same version: one wins (200), the other gets 409 with the latest copy", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const created = await postExpense(
        trip.tripId,
        trip.token,
        expenseBody(aman, [aman, riya.memberId, karan.memberId], { amount: 30000 }),
      );
      const edit = (token: string, title: string) =>
        call<{ error?: string; data?: Expense }>(putExpenseRoute, {
          params: { id: trip.tripId, eid: created.data.id },
          token,
          method: "PUT",
          body: expenseBody(aman, [aman, riya.memberId, karan.memberId], { amount: 30000, title, version: 1 }),
        });
      const results = await Promise.all([edit(trip.token, "Edited by Aman"), edit(riya.token, "Edited by Riya")]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const loser = results.find((r) => r.status === 409);
      const winnerTitle = results[0].status === 200 ? "Edited by Aman" : "Edited by Riya";
      expect(loser?.data.error).toMatch(/someone else edited/i);
      expect(loser?.data.data).toMatchObject({ title: winnerTitle, version: 2 });
      expect(await expenseById(trip.tripId, trip.token, created.data.id)).toMatchObject({ title: winnerTitle, version: 2 });
    });

    it("editing with the current version succeeds and bumps it", async () => {
      const { trip, aman, riya } = await threePeople();
      const created = await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, riya.memberId]));
      const res = await call(putExpenseRoute, {
        params: { id: trip.tripId, eid: created.data.id },
        token: trip.token,
        method: "PUT",
        body: expenseBody(aman, [aman, riya.memberId], { amount: 12345, version: 1 }),
      });
      expect(res.status).toBe(200);
      expect(await expenseById(trip.tripId, trip.token, created.data.id)).toMatchObject({ amount: 12345, version: 2 });
    });
  });

  describe("deleting expenses", () => {
    it("only the admin, the payer or the creator may delete", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const created = await postExpense(trip.tripId, riya.token, expenseBody(riya.memberId, [aman, riya.memberId, karan.memberId]));
      const del = (token: string) =>
        call(deleteExpenseRoute, { params: { id: trip.tripId, eid: created.data.id }, token, method: "DELETE" });
      expect((await del(karan.token)).status).toBe(403);
      expect((await del(riya.token)).status).toBe(200);
      expect((await state(trip.tripId, trip.token)).expenses).toHaveLength(0);
      expect((await del(trip.token)).status).toBe(404);
    });
  });

  describe("payments", () => {
    it("recording a settle-up payment changes balances, and removing it restores them", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, riya.memberId], { amount: 100000 }));
      expect((await nets(trip.tripId, trip.token))[riya.memberId]).toBe(-50000);

      const pay = await call<{ id: string }>(addPaymentRoute, {
        params: { id: trip.tripId },
        token: riya.token,
        body: { fromId: riya.memberId, toId: aman, amount: 50000 },
      });
      expect(pay.status).toBe(200);
      expect(await nets(trip.tripId, trip.token)).toEqual({ [aman]: 0, [riya.memberId]: 0, [karan.memberId]: 0 });
      const s = await state(trip.tripId, trip.token);
      expect(summarize(s.members, s.expenses, s.payments, s.trip.startDate, TZ).settlement).toEqual([]);

      const del = await call(deletePaymentRoute, { params: { id: trip.tripId, pid: pay.data.id }, token: karan.token, method: "DELETE" });
      expect(del.status).toBe(403);
      expect(
        (await call(deletePaymentRoute, { params: { id: trip.tripId, pid: pay.data.id }, token: riya.token, method: "DELETE" })).status,
      ).toBe(200);
      expect((await nets(trip.tripId, trip.token))[riya.memberId]).toBe(-50000);
    });

    it("a partial payment reduces what is owed", async () => {
      const { trip, aman, riya } = await threePeople();
      await postExpense(trip.tripId, trip.token, expenseBody(aman, [aman, riya.memberId], { amount: 100000 }));
      await call(addPaymentRoute, {
        params: { id: trip.tripId },
        token: riya.token,
        body: { fromId: riya.memberId, toId: aman, amount: 20000 },
      });
      expect((await nets(trip.tripId, trip.token))[riya.memberId]).toBe(-30000);
    });

    it("validates payments", async () => {
      const { trip, aman, riya, karan } = await threePeople();
      const pay = (token: string, body: unknown) => call(addPaymentRoute, { params: { id: trip.tripId }, token, body });
      expect((await pay(riya.token, { fromId: riya.memberId, toId: riya.memberId, amount: 100 })).status).toBe(400);
      expect((await pay(riya.token, { fromId: riya.memberId, toId: aman, amount: -100 })).status).toBe(400);
      expect((await pay(riya.token, { fromId: riya.memberId, toId: "m_notInThisTrip", amount: 100 })).status).toBe(400);
      // A member can only record payments they are part of; an admin can record any.
      expect((await pay(karan.token, { fromId: riya.memberId, toId: aman, amount: 100 })).status).toBe(403);
      expect((await pay(trip.token, { fromId: riya.memberId, toId: karan.memberId, amount: 100 })).status).toBe(200);
    });
  });
});
