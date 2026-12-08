import { handle, tokenOf } from "@/lib/server/http";
import { db, HttpError } from "@/lib/server/db";

/** Cheap polling endpoint: clients refetch the full state only when `rev` changes. */
export const GET = handle<{ id: string }>(async (req, { id }) => {
  const c = await db();
  const r = await c.query("SELECT t.rev, t.status FROM trips t JOIN members m ON m.trip_id = t.id WHERE t.id = $1 AND m.token = $2", [id, tokenOf(req)]);
  if (!r.rows[0]) throw new HttpError(401, "Not a member of this trip");
  return { rev: r.rows[0].rev, status: r.rows[0].status };
});
