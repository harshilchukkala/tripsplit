import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx, mapMember } from "@/lib/server/repo";
import { updateMemberSchema } from "@/lib/server/schemas";
import { HttpError } from "@/lib/server/db";

export const PATCH = handle<{ id: string; mid: string }>(async (req, { id, mid }) => {
  const input = await body(req, updateMemberSchema);
  return writeTx(id, tokenOf(req), {}, async ({ c, me, log }) => {
    const r = await c.query("SELECT * FROM members WHERE id = $1 AND trip_id = $2", [mid, id]);
    if (!r.rows[0]) throw new HttpError(404, "Member not found");
    const target = mapMember(r.rows[0]);
    const self = me.id === mid;
    const isAdmin = me.role === "admin";
    // Members may rename themselves or mark themselves as left; everything else is admin-only.
    if (!isAdmin && (!self || input.role !== undefined || input.joinedAt !== undefined)) throw new HttpError(403, "Only a Trip Admin can change this");
    if (input.role === "member" && target.role === "admin") {
      const n = await c.query("SELECT count(*)::int AS n FROM members WHERE trip_id = $1 AND role = 'admin'", [id]);
      if (n.rows[0].n <= 1) throw new HttpError(400, "A trip needs at least one admin");
    }
    const joinedAt = input.joinedAt ?? target.joinedAt;
    const leftAt = input.leftAt === undefined ? target.leftAt : input.leftAt;
    if (leftAt && Date.parse(leftAt) <= Date.parse(joinedAt)) throw new HttpError(400, "Leave time must be after the join time");
    if (input.name && input.name.toLowerCase() !== target.name.toLowerCase()) {
      const d = await c.query("SELECT 1 FROM members WHERE trip_id = $1 AND lower(name) = lower($2) AND id <> $3", [id, input.name, mid]);
      if (d.rowCount) throw new HttpError(409, "That name is already taken in this trip");
    }
    await c.query("UPDATE members SET name = $2, role = $3, joined_at = $4, left_at = $5, version = version + 1 WHERE id = $1", [
      mid, input.name ?? target.name, input.role ?? target.role, joinedAt, leftAt,
    ]);
    if (input.leftAt !== undefined && input.leftAt !== target.leftAt) log(input.leftAt ? `marked ${target.name} as left` : `marked ${target.name} as active again`);
    else if (input.role && input.role !== target.role) log(`made ${target.name} ${input.role === "admin" ? "an admin" : "a member"}`);
    else if (input.joinedAt) log(`changed ${target.name}'s join time`);
    else log(`updated ${target.name}`);
    return { ok: true };
  });
});

export const DELETE = handle<{ id: string; mid: string }>(async (req, { id, mid }) => {
  return writeTx(id, tokenOf(req), { admin: true }, async ({ c, me, log }) => {
    if (mid === me.id) throw new HttpError(400, "You cannot remove yourself");
    const used = await c.query(
      `SELECT 1 FROM expenses e WHERE e.trip_id = $1 AND e.deleted_at IS NULL AND (e.paid_by = $2 OR EXISTS (SELECT 1 FROM expense_splits s WHERE s.expense_id = e.id AND s.member_id = $2))
       UNION ALL SELECT 1 FROM payments WHERE trip_id = $1 AND (from_id = $2 OR to_id = $2) LIMIT 1`,
      [id, mid],
    );
    if (used.rowCount) throw new HttpError(409, "This person has expenses. Mark them as left instead of removing them.");
    const r = await c.query("DELETE FROM members WHERE id = $1 AND trip_id = $2 RETURNING name", [mid, id]);
    if (r.rows[0]) log(`removed ${r.rows[0].name}`);
    return { ok: true };
  });
});
