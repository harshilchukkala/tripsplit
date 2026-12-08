import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { expenseSchema } from "@/lib/server/schemas";
import { saveExpense } from "@/lib/server/services";
import { HttpError } from "@/lib/server/db";

export const PUT = handle<{ id: string; eid: string }>(async (req, { id, eid }) => {
  const input = await body(req, expenseSchema);
  return writeTx(id, tokenOf(req), {}, (ctx) => saveExpense(ctx, input, eid));
});

export const DELETE = handle<{ id: string; eid: string }>(async (req, { id, eid }) =>
  writeTx(id, tokenOf(req), {}, async ({ c, me, log }) => {
    const r = await c.query("SELECT title, created_by, paid_by FROM expenses WHERE id = $1 AND trip_id = $2", [eid, id]);
    if (!r.rows[0]) throw new HttpError(404, "Already deleted");
    const e = r.rows[0];
    if (me.role !== "admin" && e.created_by !== me.id && e.paid_by !== me.id) throw new HttpError(403, "Only the admin, the payer or whoever added it can delete this expense");
    await c.query("DELETE FROM expenses WHERE id = $1", [eid]);
    log(`deleted "${e.title}"`);
    return { ok: true };
  }),
);
