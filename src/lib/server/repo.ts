import type { PoolClient } from "pg";
import type { Expense, Member, Stop, Trip, TripState } from "../types";
import { db, tx, type Db } from "./db";
import { HttpError, notFound } from "./errors";
import { hashToken } from "./ids";
import {
  mapActivity,
  mapExpense,
  mapLeg,
  mapMember,
  mapPayment,
  mapStop,
  mapTrip,
  type ActivityRow,
  type ExpenseRow,
  type LegRow,
  type MemberRow,
  type PaymentRow,
  type StopRow,
  type TripRow,
} from "./rows";

export { mapMember, mapStop, mapTrip } from "./rows";

/** How many activity feed entries the trip state carries. */
const ACTIVITY_LIMIT = 60;

/** Member columns safe to read (everything except the token hash). */
const MEMBER_COLUMNS = "id, trip_id, name, role, claimed, joined_at, left_at, color, version";

const NOT_A_MEMBER = "You are not a member of this trip. Open the invite link to join.";

/** Runs a query that must return exactly one row; throws a 404 with `message` when it returns none. */
export async function requireRow<R>(c: Db, sql: string, params: unknown[], message: string): Promise<R> {
  const r = await c.query(sql, params);
  if (!r.rows[0]) throw notFound(message);
  return r.rows[0] as R;
}

/** The member a raw token belongs to in this trip, or null. Looks up by SHA-256 hash only. */
export async function getMemberByToken(c: Db, tripId: string, token: string | null): Promise<Member | null> {
  if (!token) return null;
  const r = await c.query<MemberRow>(`SELECT ${MEMBER_COLUMNS} FROM members WHERE token_hash = $1 AND trip_id = $2`, [
    hashToken(token),
    tripId,
  ]);
  return r.rows[0] ? mapMember(r.rows[0]) : null;
}

/** One member of a trip, or a 404. */
export async function loadMember(c: Db, tripId: string, memberId: string): Promise<Member> {
  const row = await requireRow<MemberRow>(
    c,
    `SELECT ${MEMBER_COLUMNS} FROM members WHERE id = $1 AND trip_id = $2`,
    [memberId, tripId],
    "Member not found",
  );
  return mapMember(row);
}

/** Members of a trip in join order (the order rounding remainders are handed out in). */
export async function loadMembers(c: Db, tripId: string): Promise<Member[]> {
  const r = await c.query<MemberRow>(`SELECT ${MEMBER_COLUMNS} FROM members WHERE trip_id = $1 ORDER BY joined_at, created_at, id`, [
    tripId,
  ]);
  return r.rows.map(mapMember);
}

/** Stops of a trip in route order. */
export async function loadStops(c: Db, tripId: string): Promise<Stop[]> {
  const r = await c.query<StopRow>("SELECT * FROM stops WHERE trip_id = $1 ORDER BY position, created_at", [tripId]);
  return r.rows.map(mapStop);
}

/**
 * Live (not deleted) expenses of a trip with their splits, oldest first, in one query.
 * Splits are aggregated in member join order. Pass `ids` to load only those expenses.
 */
export async function loadExpenses(c: Db, tripId: string, ids?: string[]): Promise<Expense[]> {
  const r = await c.query<ExpenseRow>(
    `SELECT e.*,
       COALESCE(
         json_agg(json_build_object('memberId', s.member_id, 'weight', s.weight, 'share', s.share)
                  ORDER BY m.joined_at, m.created_at, m.id) FILTER (WHERE s.member_id IS NOT NULL),
         '[]'::json) AS splits
     FROM expenses e
     LEFT JOIN expense_splits s ON s.expense_id = e.id
     LEFT JOIN members m ON m.id = s.member_id
     WHERE e.trip_id = $1 AND e.deleted_at IS NULL ${ids ? "AND e.id = ANY($2)" : ""}
     GROUP BY e.id
     ORDER BY e.occurred_at, e.created_at`,
    ids ? [tripId, ids] : [tripId],
  );
  return r.rows.map(mapExpense);
}

/**
 * Everything the trip screen needs. Authenticates first with two parallel indexed lookups
 * (so strangers never trigger the heavy reads), then loads all collections in parallel.
 */
export async function loadState(tripId: string, token: string | null): Promise<TripState> {
  const c = await db();
  const [tripResult, me] = await Promise.all([
    c.query<TripRow>("SELECT * FROM trips WHERE id = $1", [tripId]),
    getMemberByToken(c, tripId, token),
  ]);
  if (!tripResult.rows[0]) throw notFound("Trip not found");
  if (!me) throw new HttpError(401, NOT_A_MEMBER);
  const [members, stops, legs, expenses, payments, activity] = await Promise.all([
    loadMembers(c, tripId),
    loadStops(c, tripId),
    c.query<LegRow>("SELECT * FROM legs WHERE trip_id = $1", [tripId]).then((r) => r.rows.map(mapLeg)),
    loadExpenses(c, tripId),
    c.query<PaymentRow>("SELECT * FROM payments WHERE trip_id = $1 ORDER BY paid_at", [tripId]).then((r) => r.rows.map(mapPayment)),
    c
      .query<ActivityRow>("SELECT id, member_id, message, created_at FROM activity WHERE trip_id = $1 ORDER BY id DESC LIMIT $2", [
        tripId,
        ACTIVITY_LIMIT,
      ])
      .then((r) => r.rows.map(mapActivity)),
  ]);
  return { trip: mapTrip(tripResult.rows[0]), members, stops, legs, expenses, payments, activity, me };
}

/** Appends entries to a trip's activity feed in one statement. */
export async function logActivity(c: Db, tripId: string, memberId: string, messages: string[]): Promise<void> {
  if (!messages.length) return;
  await c.query("INSERT INTO activity (trip_id, member_id, message) SELECT $1, $2, msg FROM unnest($3::text[]) AS msg", [
    tripId,
    memberId,
    messages,
  ]);
}

/** Bumps the trip revision so polling clients know to refetch. */
export async function bumpRev(c: Db, tripId: string): Promise<void> {
  await c.query("UPDATE trips SET rev = rev + 1, updated_at = now() WHERE id = $1", [tripId]);
}

/** Context handed to every mutation. */
export interface WriteCtx {
  c: PoolClient;
  trip: Trip;
  me: Member;
  /** Queue an activity feed line; written only if the mutation commits. */
  log: (message: string) => void;
}

/** Access rules for a mutation. */
export interface WriteOptions {
  /** Only a Trip Admin may do this. */
  admin?: boolean;
  /** Also allowed while the trip is closed (settle-ups, reopening). */
  allowClosed?: boolean;
}

/**
 * Every mutation goes through here: authenticate, lock the trip row (serialises concurrent writes
 * to one trip so nothing interleaves), run the change, append to the activity feed, bump `rev`.
 */
export async function writeTx<T>(tripId: string, token: string | null, opts: WriteOptions, fn: (ctx: WriteCtx) => Promise<T>): Promise<T> {
  return tx(async (c) => {
    const tripRow = await requireRow<TripRow>(c, "SELECT * FROM trips WHERE id = $1 FOR UPDATE", [tripId], "Trip not found");
    const trip = mapTrip(tripRow);
    const me = await getMemberByToken(c, tripId, token);
    if (!me) throw new HttpError(401, NOT_A_MEMBER);
    if (opts.admin && me.role !== "admin") throw new HttpError(403, "Only a Trip Admin can do this");
    if (trip.status === "closed" && !opts.allowClosed)
      throw new HttpError(409, "This trip is closed. An admin can reopen it to make changes.");
    const logs: string[] = [];
    const out = await fn({ c, trip, me, log: (m) => logs.push(m) });
    await logActivity(c, tripId, me.id, logs);
    await bumpRev(c, tripId);
    return out;
  });
}
