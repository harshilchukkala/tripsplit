import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { paymentSchema } from "@/lib/server/schemas";
import { HttpError } from "@/lib/server/db";
import { newId } from "@/lib/server/ids";
import { formatMoney } from "@/lib/money/currency";

/** Record a settle-up payment (works on closed trips too, that is when people pay each other back). */
export const POST = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, paymentSchema);
  return writeTx(id, tokenOf(req), { allowClosed: true }, async ({ c, trip, me, log }) => {
    if (input.fromId === input.toId) throw new HttpError(400, "Pick two different people");
    if (me.role !== "admin" && me.id !== input.fromId && me.id !== input.toId) throw new HttpError(403, "You can only record payments you sent or received");
    const m = await c.query("SELECT id, name FROM members WHERE trip_id = $1 AND id = ANY($2)", [id, [input.fromId, input.toId]]);
    if (m.rowCount !== 2) throw new HttpError(400, "Both people must be in this trip");
    const pid = newId("p_");
    await c.query("INSERT INTO payments (id, trip_id, from_id, to_id, amount, paid_at, note) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
      pid, id, input.fromId, input.toId, input.amount, input.paidAt ?? new Date().toISOString(), input.note,
    ]);
    const name = (x: string) => m.rows.find((r) => r.id === x)?.name;
    log(`recorded ${name(input.fromId)} paid ${name(input.toId)} ${formatMoney(input.amount, trip.currency)}`);
    return { id: pid };
  });
});
