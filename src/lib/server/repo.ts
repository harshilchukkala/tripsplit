import type { PoolClient } from "pg";
import type { Activity, Expense, Leg, Member, Payment, Stop, Trip, TripState } from "../types";
import { db, HttpError, tx, type Db } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any */
const iso = (v: any): string | null => (v ? new Date(v).toISOString() : null);

export const mapTrip = (r: any): Trip => ({
  id: r.id, name: r.name, description: r.description, startDate: r.start_date, endDate: r.end_date, currency: r.currency,
  timezone: r.timezone, joinCode: r.join_code, status: r.status, closedAt: iso(r.closed_at), budget: r.budget,
  rev: r.rev, createdAt: iso(r.created_at)!, isDemo: r.is_demo,
});
export const mapMember = (r: any): Member => ({
  id: r.id, name: r.name, role: r.role, claimed: r.claimed, joinedAt: iso(r.joined_at)!, leftAt: iso(r.left_at), color: r.color, version: r.version,
});
export const mapStop = (r: any): Stop => ({
  id: r.id, name: r.name, position: r.position, lat: r.lat, lng: r.lng, arriveAt: iso(r.arrive_at), departAt: iso(r.depart_at),
  stayMinutes: r.stay_minutes, notes: r.notes, version: r.version,
});
const mapLeg = (r: any): Leg => ({ fromStopId: r.from_stop_id, toStopId: r.to_stop_id, mode: r.mode, notes: r.notes });
const mapPayment = (r: any): Payment => ({ id: r.id, fromId: r.from_id, toId: r.to_id, amount: r.amount, paidAt: iso(r.paid_at)!, note: r.note });

export async function getMemberByToken(c: Db, tripId: string, token: string | null): Promise<Member | null> {
  if (!token) return null;
  const r = await c.query("SELECT * FROM members WHERE token = $1 AND trip_id = $2", [token, tripId]);
  return r.rows[0] ? mapMember(r.rows[0]) : null;
}

export async function loadExpenses(c: Db, tripId: string, ids?: string[]): Promise<Expense[]> {
  const ex = await c.query(
    `SELECT * FROM expenses WHERE trip_id = $1 AND deleted_at IS NULL ${ids ? "AND id = ANY($2)" : ""} ORDER BY occurred_at, created_at`,
    ids ? [tripId, ids] : [tripId],
  );
  if (!ex.rows.length) return [];
  const sp = await c.query(
    `SELECT s.* FROM expense_splits s JOIN members m ON m.id = s.member_id WHERE s.expense_id = ANY($1) ORDER BY m.joined_at, m.created_at, m.id`,
    [ex.rows.map((r) => r.id)],
  );
  const byExp = new Map<string, Expense["splits"]>();
  for (const s of sp.rows) {
    const arr = byExp.get(s.expense_id) ?? [];
    arr.push({ memberId: s.member_id, weight: s.weight, share: s.share });
    byExp.set(s.expense_id, arr);
  }
  return ex.rows.map((r) => ({
    id: r.id, title: r.title, amount: r.amount, currency: r.currency, fxRate: r.fx_rate, baseAmount: r.base_amount, category: r.category,
    occurredAt: iso(r.occurred_at)!, paidBy: r.paid_by, splitType: r.split_type, isFixed: r.is_fixed, stopId: r.stop_id, notes: r.notes,
    splits: byExp.get(r.id) ?? [], createdBy: r.created_by, version: r.version, createdAt: iso(r.created_at)!,
  }));
}

export async function loadMembers(c: Db, tripId: string): Promise<Member[]> {
  const r = await c.query("SELECT * FROM members WHERE trip_id = $1 ORDER BY joined_at, created_at, id", [tripId]);
  return r.rows.map(mapMember);
}

export async function loadStops(c: Db, tripId: string): Promise<Stop[]> {
  const r = await c.query("SELECT * FROM stops WHERE trip_id = $1 ORDER BY position, created_at", [tripId]);
  return r.rows.map(mapStop);
}

export async function loadState(tripId: string, token: string | null): Promise<TripState> {
  const c = await db();
  const t = await c.query("SELECT * FROM trips WHERE id = $1", [tripId]);
  if (!t.rows[0]) throw new HttpError(404, "Trip not found");
  const me = await getMemberByToken(c, tripId, token);
  if (!me) throw new HttpError(401, "You are not a member of this trip. Open the invite link to join.");
  const [members, stops, legs, expenses, payments, activity] = await Promise.all([
    loadMembers(c, tripId),
    loadStops(c, tripId),
    c.query("SELECT * FROM legs WHERE trip_id = $1", [tripId]).then((r) => r.rows.map(mapLeg)),
    loadExpenses(c, tripId),
    c.query("SELECT * FROM payments WHERE trip_id = $1 ORDER BY paid_at", [tripId]).then((r) => r.rows.map(mapPayment)),
    c.query("SELECT id, member_id, message, created_at FROM activity WHERE trip_id = $1 ORDER BY id DESC LIMIT 60", [tripId]).then((r) =>
      r.rows.map((a): Activity => ({ id: a.id, memberId: a.member_id, message: a.message, createdAt: iso(a.created_at)! })),
    ),
  ]);
  return { trip: mapTrip(t.rows[0]), members, stops, legs, expenses, payments, activity, me };
}

export interface WriteCtx {
  c: PoolClient;
  trip: Trip;
  me: Member;
  log: (message: string) => void;
}

/**
 * Every mutation goes through here: authenticate, lock the trip row (serialises concurrent writes
 * to one trip so nothing interleaves), run the change, append to the activity feed, bump `rev`.
 */
export async function writeTx<T>(
  tripId: string,
  token: string | null,
  opts: { admin?: boolean; allowClosed?: boolean },
  fn: (ctx: WriteCtx) => Promise<T>,
): Promise<T> {
  return tx(async (c) => {
    const t = await c.query("SELECT * FROM trips WHERE id = $1 FOR UPDATE", [tripId]);
    if (!t.rows[0]) throw new HttpError(404, "Trip not found");
    const trip = mapTrip(t.rows[0]);
    const me = await getMemberByToken(c, tripId, token);
    if (!me) throw new HttpError(401, "You are not a member of this trip");
    if (opts.admin && me.role !== "admin") throw new HttpError(403, "Only a Trip Admin can do this");
    if (trip.status === "closed" && !opts.allowClosed) throw new HttpError(409, "This trip is closed. An admin can reopen it to make changes.");
    const logs: string[] = [];
    const out = await fn({ c, trip, me, log: (m) => logs.push(m) });
    for (const m of logs) await c.query("INSERT INTO activity (trip_id, member_id, message) VALUES ($1, $2, $3)", [tripId, me.id, m]);
    await c.query("UPDATE trips SET rev = rev + 1, updated_at = now() WHERE id = $1", [tripId]);
    return out;
  });
}
