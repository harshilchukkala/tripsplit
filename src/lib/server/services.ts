import type { PoolClient } from "pg";
import type { z } from "zod";
import type { Member, TravelMode } from "../types";
import { convertMinor } from "../money/currency";
import { inactiveReason } from "../money/eligibility";
import { computeShares } from "../money/split";
import { zonedTime } from "../time";
import { HttpError, tx } from "./db";
import { colorFor, newId, newJoinCode, newToken } from "./ids";
import { loadExpenses, loadMembers, loadStops, type WriteCtx } from "./repo";
import type { createTripSchema, expenseSchema } from "./schemas";

const GAP = 1024;

/** When someone joins: before the trip starts they count from day 1; once it is under way, from now. */
export function joinInstant(startDate: string, timezone: string): string {
  const start = zonedTime(startDate, "00:00", timezone);
  return Date.now() > Date.parse(start) ? new Date().toISOString() : start;
}

export async function createTrip(input: z.infer<typeof createTripSchema>, opts: { isDemo?: boolean } = {}) {
  return tx(async (c) => {
    const tripId = newId("t_");
    let code = newJoinCode();
    for (let i = 0; i < 5; i++) {
      const r = await c.query("SELECT 1 FROM trips WHERE join_code = $1", [code]);
      if (!r.rowCount) break;
      code = newJoinCode();
    }
    await c.query(
      `INSERT INTO trips (id, name, description, start_date, end_date, currency, timezone, join_code, budget, is_demo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [tripId, input.name, input.description, input.startDate, input.endDate, input.currency, input.timezone, code, input.budget ?? null, !!opts.isDemo],
    );
    const memberId = newId("m_");
    const token = newToken();
    const joinedAt = zonedTime(input.startDate, "00:00", input.timezone);
    await c.query(
      `INSERT INTO members (id, trip_id, name, role, token, claimed, joined_at, color) VALUES ($1,$2,$3,'admin',$4,TRUE,$5,$6)`,
      [memberId, tripId, input.creatorName, token, joinedAt, colorFor(0)],
    );
    const a = newId("s_");
    const b = newId("s_");
    await c.query("INSERT INTO stops (id, trip_id, name, position) VALUES ($1,$2,$3,$4), ($5,$2,$6,$7)", [a, tripId, input.origin, GAP, b, input.destination, GAP * 2]);
    await c.query("INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode) VALUES ($1,$2,$3,$4)", [tripId, a, b, input.mode]);
    await c.query("INSERT INTO activity (trip_id, member_id, message) VALUES ($1,$2,$3)", [tripId, memberId, `created the trip "${input.name}"`]);
    return { tripId, memberId, token, joinCode: code, stopIds: [a, b] };
  });
}

/* ---------------- route ---------------- */

async function legMode(c: PoolClient, from: string, to: string): Promise<TravelMode | null> {
  const r = await c.query("SELECT mode FROM legs WHERE from_stop_id = $1 AND to_stop_id = $2", [from, to]);
  return r.rows[0]?.mode ?? null;
}

async function ensureLeg(c: PoolClient, tripId: string, from: string, to: string, mode: TravelMode) {
  await c.query(
    "INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode) VALUES ($1,$2,$3,$4) ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING",
    [tripId, from, to, mode],
  );
}

/** Position for a stop placed right after `afterId` (null = first, undefined = last), plus its new neighbours. */
async function slot(c: PoolClient, tripId: string, afterId: string | null | undefined, excludeId?: string) {
  let stops = (await loadStops(c, tripId)).filter((s) => s.id !== excludeId);
  let idx: number; // index the new stop will take
  if (afterId === undefined) idx = stops.length;
  else if (afterId === null) idx = 0;
  else {
    const i = stops.findIndex((s) => s.id === afterId);
    if (i < 0) throw new HttpError(409, "The stop you picked was removed by someone else. Refresh and try again.");
    idx = i + 1;
  }
  const prev = stops[idx - 1];
  const next = stops[idx];
  let pos = prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + GAP : next ? next.position - GAP : GAP;
  if (prev && next && next.position - prev.position < 1e-6) {
    // Positions got too close after many inserts: renumber everything once.
    for (let i = 0; i < stops.length; i++) await c.query("UPDATE stops SET position = $1 WHERE id = $2", [(i + 1) * GAP, stops[i].id]);
    stops = stops.map((s, i) => ({ ...s, position: (i + 1) * GAP }));
    pos = (stops[idx - 1].position + stops[idx].position) / 2;
  }
  return { pos, prev: stops[idx - 1] ?? null, next: stops[idx] ?? null };
}

/** Link a stop into the route between prev and next, inheriting the old prev->next travel mode. */
async function linkIn(c: PoolClient, tripId: string, id: string, prev: { id: string } | null, next: { id: string } | null) {
  const inherited = prev && next ? await legMode(c, prev.id, next.id) : null;
  const fallback: TravelMode = inherited ?? "car";
  if (prev) await ensureLeg(c, tripId, prev.id, id, fallback);
  if (next) await ensureLeg(c, tripId, id, next.id, fallback);
}

/** Before a stop leaves its slot, join its neighbours with the mode used to reach it. */
async function unlink(c: PoolClient, tripId: string, id: string) {
  const stops = await loadStops(c, tripId);
  const i = stops.findIndex((s) => s.id === id);
  const prev = stops[i - 1];
  const next = stops[i + 1];
  if (prev && next) await ensureLeg(c, tripId, prev.id, next.id, (await legMode(c, prev.id, id)) ?? (await legMode(c, id, next.id)) ?? "car");
}

export async function insertStop(ctx: WriteCtx, input: { name: string; afterStopId?: string | null } & Record<string, unknown>) {
  const { c, trip } = ctx;
  const { pos, prev, next } = await slot(c, trip.id, input.afterStopId);
  const id = newId("s_");
  await c.query(
    `INSERT INTO stops (id, trip_id, name, position, lat, lng, arrive_at, depart_at, stay_minutes, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, trip.id, input.name, pos, input.lat ?? null, input.lng ?? null, input.arriveAt ?? null, input.departAt ?? null, input.stayMinutes ?? null, input.notes ?? ""],
  );
  await linkIn(c, trip.id, id, prev, next);
  ctx.log(prev && next ? `added stop ${input.name} between ${prev.name} and ${next.name}` : `added stop ${input.name}`);
  return { id };
}

export async function moveStop(ctx: WriteCtx, id: string, afterId: string | null) {
  const { c, trip } = ctx;
  await unlink(c, trip.id, id);
  const { pos, prev, next } = await slot(c, trip.id, afterId, id);
  await c.query("UPDATE stops SET position = $1, version = version + 1 WHERE id = $2", [pos, id]);
  await linkIn(c, trip.id, id, prev, next);
}

export async function deleteStop(ctx: WriteCtx, id: string) {
  const { c, trip } = ctx;
  const stops = await loadStops(c, trip.id);
  const s = stops.find((x) => x.id === id);
  if (!s) throw new HttpError(404, "Stop already removed");
  if (stops.length <= 2) throw new HttpError(400, "A route needs at least an origin and a destination");
  await unlink(c, trip.id, id);
  await c.query("DELETE FROM stops WHERE id = $1", [id]);
  ctx.log(`removed stop ${s.name}`);
}

/* ---------------- expenses ---------------- */

export async function saveExpense(ctx: WriteCtx, input: z.infer<typeof expenseSchema>, existingId?: string) {
  const { c, trip, me } = ctx;
  const members = await loadMembers(c, trip.id);
  const byId = new Map<string, Member>(members.map((m) => [m.id, m]));
  if (!byId.has(input.paidBy)) throw new HttpError(400, "The payer is not part of this trip");
  for (const s of input.splits) if (!byId.has(s.memberId)) throw new HttpError(400, "Someone in the split is not part of this trip");
  if (input.stopId) {
    const r = await c.query("SELECT 1 FROM stops WHERE id = $1 AND trip_id = $2", [input.stopId, trip.id]);
    if (!r.rowCount) input.stopId = null;
  }

  let previousIds = new Set<string>();
  let old: Awaited<ReturnType<typeof loadExpenses>>[number] | undefined;
  if (existingId) {
    [old] = await loadExpenses(c, trip.id, [existingId]);
    if (!old) throw new HttpError(404, "This expense was deleted by someone else");
    if (input.version !== undefined && input.version !== old.version)
      throw new HttpError(409, "Someone else edited this expense while you were editing. Their version is now shown; reapply your change.", old);
    previousIds = new Set(old.splits.map((s) => s.memberId));
  }

  // Late-joiner / early-leaver rule. Only an admin may include someone who was not active at that time.
  for (const s of input.splits) {
    const m = byId.get(s.memberId)!;
    const why = inactiveReason(m, input.occurredAt);
    if (why && me.role !== "admin" && !previousIds.has(m.id))
      throw new HttpError(403, `${why}. Only a Trip Admin can include them explicitly.`);
  }

  const currency = (input.currency ?? trip.currency).toUpperCase();
  const fxRate = currency === trip.currency ? 1 : input.fxRate;
  if (!fxRate) throw new HttpError(400, `Enter an exchange rate from ${currency} to ${trip.currency}`);
  const baseAmount = convertMinor(input.amount, currency, trip.currency, fxRate);
  // Keep a stable order (join order) so rounding remainders are deterministic.
  const order = new Map(members.map((m, i) => [m.id, i]));
  const entries = [...input.splits].sort((a, b) => order.get(a.memberId)! - order.get(b.memberId)!);
  const shares = computeShares(input.splitType, input.amount, baseAmount, entries);

  const id = existingId ?? newId("e_");
  const vals = [
    input.title, input.amount, currency, fxRate, baseAmount, input.category, input.occurredAt, input.paidBy,
    input.splitType, input.isFixed, input.stopId ?? null, input.notes,
  ];
  if (existingId) {
    await c.query(
      `UPDATE expenses SET title=$1, amount=$2, currency=$3, fx_rate=$4, base_amount=$5, category=$6, occurred_at=$7, paid_by=$8,
       split_type=$9, is_fixed=$10, stop_id=$11, notes=$12, version = version + 1 WHERE id = $13`,
      [...vals, id],
    );
    await c.query("DELETE FROM expense_splits WHERE expense_id = $1", [id]);
  } else {
    await c.query(
      `INSERT INTO expenses (title, amount, currency, fx_rate, base_amount, category, occurred_at, paid_by, split_type, is_fixed, stop_id, notes, id, trip_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [...vals, id, trip.id, me.id],
    );
  }
  for (const s of shares)
    await c.query("INSERT INTO expense_splits (expense_id, member_id, weight, share) VALUES ($1,$2,$3,$4)", [id, s.memberId, s.weight, s.share]);
  const payer = byId.get(input.paidBy)!.name;
  ctx.log(existingId ? `edited "${input.title}"` : `added "${input.title}" paid by ${payer}`);
  return { id };
}

export async function addMember(c: PoolClient, tripId: string, name: string, joinedAt: string, opts: { token?: string | null; leftAt?: string | null } = {}) {
  const count = await c.query("SELECT count(*)::int AS n FROM members WHERE trip_id = $1", [tripId]);
  const dupe = await c.query("SELECT 1 FROM members WHERE trip_id = $1 AND lower(name) = lower($2)", [tripId, name]);
  if (dupe.rowCount) throw new HttpError(409, `Someone called ${name} is already in this trip. Use a different name, or claim that person if it is you.`);
  const id = newId("m_");
  await c.query(
    `INSERT INTO members (id, trip_id, name, role, token, claimed, joined_at, left_at, color) VALUES ($1,$2,$3,'member',$4,$5,$6,$7,$8)`,
    [id, tripId, name, opts.token ?? null, !!opts.token, joinedAt, opts.leftAt ?? null, colorFor(count.rows[0].n)],
  );
  return id;
}
