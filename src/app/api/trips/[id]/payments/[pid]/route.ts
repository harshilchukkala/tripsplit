import { handle, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { HttpError } from "@/lib/server/db";

export const DELETE = handle<{ id: string; pid: string }>(async (req, { id, pid }) =>
  writeTx(id, tokenOf(req), { allowClosed: true }, async ({ c, me, log }) => {
    const r = await c.query("SELECT from_id, to_id FROM payments WHERE id = $1 AND trip_id = $2", [pid, id]);
    if (!r.rows[0]) throw new HttpError(404, "Already removed");
    if (me.role !== "admin" && me.id !== r.rows[0].from_id && me.id !== r.rows[0].to_id) throw new HttpError(403, "Not allowed");
    await c.query("DELETE FROM payments WHERE id = $1", [pid]);
    log("removed a recorded payment");
    return { ok: true };
  }),
);
