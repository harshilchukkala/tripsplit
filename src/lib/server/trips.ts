import type { PoolClient } from "pg";
import type { Member, Trip } from "../types";
import { zonedTime } from "../time";
import { db, tx } from "./db";
import { HttpError } from "./errors";
import { colorFor, hashToken, newId, newJoinCode, newToken } from "./ids";
import { addMember } from "./members";
import { bumpRev, logActivity, mapTrip, requireRow, type WriteCtx } from "./repo";
import type { MemberRow, TripRow } from "./rows";
import type { CreateTripInput, JoinInput, UpdateTripInput } from "./schemas";
import { STOP_POSITION_GAP } from "./stops";

/** A fresh join code collides with an existing one roughly 1 in 10^9 times; retry a few times. */
const JOIN_CODE_ATTEMPTS = 5;

/** When someone joins: before the trip starts they count from day 1; once it is under way, from now. */
export function joinInstant(startDate: string, timezone: string): string {
  const start = zonedTime(startDate, "00:00", timezone);
  return Date.now() > Date.parse(start) ? new Date().toISOString() : start;
}

/** Inserts the trip row with a unique join code and returns that code. */
async function insertTripRow(c: PoolClient, tripId: string, input: CreateTripInput, isDemo: boolean): Promise<string> {
  for (let attempt = 0; attempt < JOIN_CODE_ATTEMPTS; attempt++) {
    const code = newJoinCode();
    const r = await c.query(
      `INSERT INTO trips (id, name, description, start_date, end_date, currency, timezone, join_code, budget, is_demo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (join_code) DO NOTHING`,
      [
        tripId,
        input.name,
        input.description,
        input.startDate,
        input.endDate,
        input.currency,
        input.timezone,
        code,
        input.budget ?? null,
        isDemo,
      ],
    );
    if (r.rowCount) return code;
  }
  throw new HttpError(503, "Could not create the trip right now. Please try again.");
}

/**
 * Creates a trip with its creator as Trip Admin and a two-stop route (origin to destination).
 * Returns the creator's raw token; only its hash is stored.
 */
export async function createTrip(input: CreateTripInput, opts: { isDemo?: boolean } = {}) {
  return tx(async (c) => {
    const tripId = newId("t_");
    const joinCode = await insertTripRow(c, tripId, input, !!opts.isDemo);
    const memberId = newId("m_");
    const token = newToken();
    const joinedAt = zonedTime(input.startDate, "00:00", input.timezone);
    await c.query(
      "INSERT INTO members (id, trip_id, name, role, token_hash, claimed, joined_at, color) VALUES ($1,$2,$3,'admin',$4,TRUE,$5,$6)",
      [memberId, tripId, input.creatorName, hashToken(token), joinedAt, colorFor(0)],
    );
    const origin = newId("s_");
    const destination = newId("s_");
    await c.query("INSERT INTO stops (id, trip_id, name, position) VALUES ($1,$2,$3,$4), ($5,$2,$6,$7)", [
      origin,
      tripId,
      input.origin,
      STOP_POSITION_GAP,
      destination,
      input.destination,
      STOP_POSITION_GAP * 2,
    ]);
    await c.query("INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode) VALUES ($1,$2,$3,$4)", [
      tripId,
      origin,
      destination,
      input.mode,
    ]);
    await logActivity(c, tripId, memberId, [`created the trip "${input.name}"`]);
    return { tripId, memberId, token, joinCode, stopIds: [origin, destination] };
  });
}

/** The base currency is fixed once money has been recorded in it. */
async function assertNoExpenses(c: PoolClient, tripId: string) {
  const r = await c.query("SELECT 1 FROM expenses WHERE trip_id = $1 AND deleted_at IS NULL LIMIT 1", [tripId]);
  if (r.rowCount) throw new HttpError(409, "The base currency cannot change once expenses exist");
}

/** Activity-log line for a settings change. */
export function describeTripChange(from: Trip["status"], to: Trip["status"] | undefined): string {
  if (to === "closed" && from !== "closed") return "closed the trip and generated the settlement";
  if (to === "active" && from === "closed") return "reopened the trip";
  return "updated trip settings";
}

/** Admin edit of trip settings, including closing and reopening the trip. */
export async function updateTrip({ c, trip, log }: WriteCtx, input: UpdateTripInput): Promise<void> {
  if (trip.status === "closed" && input.status !== "active") throw new HttpError(409, "Reopen the trip before changing its settings");
  const start = input.startDate ?? trip.startDate;
  const end = input.endDate ?? trip.endDate;
  if (end < start) throw new HttpError(400, "End date must be on or after the start date");
  if (input.currency && input.currency !== trip.currency) await assertNoExpenses(c, trip.id);
  await c.query(
    `UPDATE trips SET name = COALESCE($2, name), description = COALESCE($3, description), start_date = $4, end_date = $5,
       currency = COALESCE($6, currency), timezone = COALESCE($7, timezone),
       budget = CASE WHEN $8::boolean THEN $9::bigint ELSE budget END,
       status = COALESCE($10, status),
       closed_at = CASE WHEN $10 = 'closed' THEN now() WHEN $10 = 'active' THEN NULL ELSE closed_at END
     WHERE id = $1`,
    [
      trip.id,
      input.name ?? null,
      input.description ?? null,
      start,
      end,
      input.currency ?? null,
      input.timezone ?? null,
      input.budget !== undefined,
      input.budget ?? null,
      input.status ?? null,
    ],
  );
  log(describeTripChange(trip.status, input.status));
}

/** Deletes a trip and everything in it (cascades). */
export async function deleteTrip({ c, trip }: WriteCtx): Promise<void> {
  await c.query("DELETE FROM trips WHERE id = $1", [trip.id]);
}

/** Public preview behind an invite code: trip basics and who can still be claimed. */
export async function joinPreview(code: string) {
  const c = await db();
  const row = await requireRow<TripRow>(
    c,
    "SELECT * FROM trips WHERE join_code = $1",
    [code.toUpperCase()],
    "No trip found for this code. Check the link or code.",
  );
  const trip = mapTrip(row);
  const members = await c.query<Pick<MemberRow, "id" | "name" | "claimed" | "color">>(
    "SELECT id, name, claimed, color FROM members WHERE trip_id = $1 ORDER BY joined_at, created_at",
    [trip.id],
  );
  return {
    trip: {
      id: trip.id,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      currency: trip.currency,
      status: trip.status,
      timezone: trip.timezone,
    },
    members: members.rows,
  };
}

/** Claims an unclaimed member placeholder for a new device; returns its id or a 409. */
async function claimMember(c: PoolClient, trip: Trip, memberId: Member["id"], tokenHash: string): Promise<string> {
  const r = await c.query<{ id: string }>(
    "UPDATE members SET token_hash = $1, claimed = TRUE WHERE id = $2 AND trip_id = $3 AND claimed = FALSE RETURNING id",
    [tokenHash, memberId, trip.id],
  );
  if (!r.rows[0]) throw new HttpError(409, "That person has already been claimed on another device");
  return r.rows[0].id;
}

/**
 * Joins a trip by invite code, either as a new member (recorded join time, see joinInstant) or by
 * claiming a placeholder the admin added. Returns the new raw token once.
 */
export async function joinTrip(code: string, input: JoinInput) {
  return tx(async (c) => {
    const row = await requireRow<TripRow>(
      c,
      "SELECT * FROM trips WHERE join_code = $1 FOR UPDATE",
      [code.toUpperCase()],
      "No trip found for this code",
    );
    const trip = mapTrip(row);
    if (trip.status === "closed") throw new HttpError(409, "This trip is already closed");
    const token = newToken();
    let memberId: string;
    if ("claimMemberId" in input) {
      memberId = await claimMember(c, trip, input.claimMemberId, hashToken(token));
      await logActivity(c, trip.id, memberId, ["joined from the invite link"]);
    } else {
      memberId = await addMember(c, trip.id, input.name, joinInstant(trip.startDate, trip.timezone), { token });
      await logActivity(c, trip.id, memberId, ["joined the trip"]);
    }
    await bumpRev(c, trip.id);
    return { tripId: trip.id, memberId, token };
  });
}

/** Cheap polling probe: one indexed query returning the trip revision for a member. */
export async function tripRevision(tripId: string, token: string | null): Promise<{ rev: number; status: Trip["status"] }> {
  if (!token) throw new HttpError(401, "Not a member of this trip");
  const c = await db();
  const r = await c.query<Pick<TripRow, "rev" | "status">>(
    "SELECT t.rev, t.status FROM members m JOIN trips t ON t.id = m.trip_id WHERE m.token_hash = $1 AND m.trip_id = $2",
    [hashToken(token), tripId],
  );
  if (!r.rows[0]) throw new HttpError(401, "Not a member of this trip");
  return { rev: r.rows[0].rev, status: r.rows[0].status };
}
