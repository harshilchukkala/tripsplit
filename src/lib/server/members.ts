import type { PoolClient } from "pg";
import { HttpError } from "./errors";
import { colorFor, hashToken, newId } from "./ids";
import { loadMember, type WriteCtx } from "./repo";
import type { UpdateMemberInput } from "./schemas";

/**
 * Adds a member to a trip. With `opts.token` (raw, hashed before storing) the member is claimed
 * by that device; without it they are a placeholder someone can claim later from the invite link.
 */
export async function addMember(
  c: PoolClient,
  tripId: string,
  name: string,
  joinedAt: string,
  opts: { token?: string | null; leftAt?: string | null } = {},
): Promise<string> {
  const existing = await c.query<{ n: number; taken: boolean }>(
    "SELECT count(*)::int AS n, COALESCE(bool_or(lower(name) = lower($2)), FALSE) AS taken FROM members WHERE trip_id = $1",
    [tripId, name],
  );
  const { n, taken } = existing.rows[0];
  if (taken)
    throw new HttpError(409, `Someone called ${name} is already in this trip. Use a different name, or claim that person if it is you.`);
  const id = newId("m_");
  await c.query(
    "INSERT INTO members (id, trip_id, name, role, token_hash, claimed, joined_at, left_at, color) VALUES ($1,$2,$3,'member',$4,$5,$6,$7,$8)",
    [id, tripId, name, opts.token ? hashToken(opts.token) : null, !!opts.token, joinedAt, opts.leftAt ?? null, colorFor(n)],
  );
  return id;
}

/** Activity line describing a member edit (most significant change wins). */
function describeMemberChange(name: string, input: UpdateMemberInput, before: { leftAt: string | null; role: string }): string {
  if (input.leftAt !== undefined && input.leftAt !== before.leftAt)
    return input.leftAt ? `marked ${name} as left` : `marked ${name} as active again`;
  if (input.role && input.role !== before.role) return `made ${name} ${input.role === "admin" ? "an admin" : "a member"}`;
  if (input.joinedAt) return `changed ${name}'s join time`;
  return `updated ${name}`;
}

/** Members may rename themselves or mark themselves as left; anything else is for admins. */
function assertMayEditMember(me: { id: string; role: string }, memberId: string, input: UpdateMemberInput) {
  if (me.role === "admin") return;
  if (me.id !== memberId || input.role !== undefined || input.joinedAt !== undefined)
    throw new HttpError(403, "Only a Trip Admin can change this");
}

/** Refuses to demote the last admin: a trip always keeps one. */
async function assertAnotherAdmin(c: PoolClient, tripId: string) {
  const admins = await c.query<{ n: number }>("SELECT count(*)::int AS n FROM members WHERE trip_id = $1 AND role = 'admin'", [tripId]);
  if (admins.rows[0].n <= 1) throw new HttpError(400, "A trip needs at least one admin");
}

/** Names are unique within a trip, ignoring case. */
async function assertNameFree(c: PoolClient, tripId: string, name: string, memberId: string) {
  const dupe = await c.query("SELECT 1 FROM members WHERE trip_id = $1 AND lower(name) = lower($2) AND id <> $3", [tripId, name, memberId]);
  if (dupe.rowCount) throw new HttpError(409, "That name is already taken in this trip");
}

/**
 * Edits a member. Members may rename themselves or mark themselves as left; changing roles,
 * join times or other people is admin-only. A trip always keeps at least one admin.
 */
export async function updateMember(ctx: WriteCtx, memberId: string, input: UpdateMemberInput): Promise<void> {
  const { c, trip, me, log } = ctx;
  const target = await loadMember(c, trip.id, memberId);
  assertMayEditMember(me, memberId, input);
  if (input.role === "member" && target.role === "admin") await assertAnotherAdmin(c, trip.id);
  const joinedAt = input.joinedAt ?? target.joinedAt;
  const leftAt = input.leftAt === undefined ? target.leftAt : input.leftAt;
  if (leftAt && Date.parse(leftAt) <= Date.parse(joinedAt)) throw new HttpError(400, "Leave time must be after the join time");
  if (input.name && input.name.toLowerCase() !== target.name.toLowerCase()) await assertNameFree(c, trip.id, input.name, memberId);
  await c.query("UPDATE members SET name = $2, role = $3, joined_at = $4, left_at = $5, version = version + 1 WHERE id = $1", [
    memberId,
    input.name ?? target.name,
    input.role ?? target.role,
    joinedAt,
    leftAt,
  ]);
  log(describeMemberChange(target.name, input, target));
}

/** Admin removes a member who has no expenses or payments (otherwise they should be marked as left). */
export async function removeMember({ c, trip, me, log }: WriteCtx, memberId: string): Promise<void> {
  if (memberId === me.id) throw new HttpError(400, "You cannot remove yourself");
  const used = await c.query(
    `SELECT 1 FROM expenses e WHERE e.trip_id = $1 AND e.deleted_at IS NULL
       AND (e.paid_by = $2 OR EXISTS (SELECT 1 FROM expense_splits s WHERE s.expense_id = e.id AND s.member_id = $2))
     UNION ALL SELECT 1 FROM payments WHERE trip_id = $1 AND (from_id = $2 OR to_id = $2) LIMIT 1`,
    [trip.id, memberId],
  );
  if (used.rowCount) throw new HttpError(409, "This person has expenses. Mark them as left instead of removing them.");
  const r = await c.query<{ name: string }>("DELETE FROM members WHERE id = $1 AND trip_id = $2 RETURNING name", [memberId, trip.id]);
  if (r.rows[0]) log(`removed ${r.rows[0].name}`);
}
