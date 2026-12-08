import { handle, body } from "@/lib/server/http";
import { db, HttpError, tx } from "@/lib/server/db";
import { mapMember, mapTrip } from "@/lib/server/repo";
import { joinSchema } from "@/lib/server/schemas";
import { addMember, joinInstant } from "@/lib/server/services";
import { newToken } from "@/lib/server/ids";

export const GET = handle<{ code: string }>(async (_req, { code }) => {
  const c = await db();
  const t = await c.query("SELECT * FROM trips WHERE join_code = $1", [code.toUpperCase()]);
  if (!t.rows[0]) throw new HttpError(404, "No trip found for this code. Check the link or code.");
  const trip = mapTrip(t.rows[0]);
  const m = await c.query("SELECT * FROM members WHERE trip_id = $1 ORDER BY joined_at, created_at", [trip.id]);
  const members = m.rows.map(mapMember);
  return {
    trip: { id: trip.id, name: trip.name, startDate: trip.startDate, endDate: trip.endDate, currency: trip.currency, status: trip.status, timezone: trip.timezone },
    members: members.map((x) => ({ id: x.id, name: x.name, claimed: x.claimed, color: x.color })),
  };
});

export const POST = handle<{ code: string }>(async (req, { code }) => {
  const input = await body(req, joinSchema);
  return tx(async (c) => {
    const t = await c.query("SELECT * FROM trips WHERE join_code = $1 FOR UPDATE", [code.toUpperCase()]);
    if (!t.rows[0]) throw new HttpError(404, "No trip found for this code");
    const trip = mapTrip(t.rows[0]);
    if (trip.status === "closed") throw new HttpError(409, "This trip is already closed");
    const token = newToken();
    let memberId: string;
    if ("claimMemberId" in input) {
      const r = await c.query("UPDATE members SET token = $1, claimed = TRUE WHERE id = $2 AND trip_id = $3 AND claimed = FALSE RETURNING id, name", [token, input.claimMemberId, trip.id]);
      if (!r.rows[0]) throw new HttpError(409, "That person has already been claimed on another device");
      memberId = r.rows[0].id;
      await c.query("INSERT INTO activity (trip_id, member_id, message) VALUES ($1,$2,$3)", [trip.id, memberId, "joined from the invite link"]);
    } else {
      const joinedAt = joinInstant(trip.startDate, trip.timezone);
      memberId = await addMember(c, trip.id, input.name, joinedAt, { token });
      await c.query("INSERT INTO activity (trip_id, member_id, message) VALUES ($1,$2,$3)", [trip.id, memberId, "joined the trip"]);
    }
    await c.query("UPDATE trips SET rev = rev + 1 WHERE id = $1", [trip.id]);
    return { tripId: trip.id, memberId, token };
  });
});
