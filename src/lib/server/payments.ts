import { formatMoney } from "../money/currency";
import { HttpError } from "./errors";
import { newId } from "./ids";
import { requireRow, type WriteCtx } from "./repo";
import type { PaymentInput } from "./schemas";

/**
 * Records a settle-up payment (also on closed trips: that is when people pay each other back).
 * Members may record payments they sent or received; the admin may record any.
 */
export async function recordPayment({ c, trip, me, log }: WriteCtx, input: PaymentInput): Promise<{ id: string }> {
  if (input.fromId === input.toId) throw new HttpError(400, "Pick two different people");
  if (me.role !== "admin" && me.id !== input.fromId && me.id !== input.toId)
    throw new HttpError(403, "You can only record payments you sent or received");
  const people = await c.query<{ id: string; name: string }>("SELECT id, name FROM members WHERE trip_id = $1 AND id = ANY($2)", [
    trip.id,
    [input.fromId, input.toId],
  ]);
  if (people.rowCount !== 2) throw new HttpError(400, "Both people must be in this trip");
  const id = newId("p_");
  await c.query("INSERT INTO payments (id, trip_id, from_id, to_id, amount, paid_at, note) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
    id,
    trip.id,
    input.fromId,
    input.toId,
    input.amount,
    input.paidAt ?? new Date().toISOString(),
    input.note,
  ]);
  const name = (memberId: string) => people.rows.find((r) => r.id === memberId)?.name;
  log(`recorded ${name(input.fromId)} paid ${name(input.toId)} ${formatMoney(input.amount, trip.currency)}`);
  return { id };
}

/** Removes a recorded payment. Allowed for the admin and the two people involved. */
export async function deletePayment({ c, trip, me, log }: WriteCtx, paymentId: string): Promise<void> {
  const p = await requireRow<{ from_id: string; to_id: string }>(
    c,
    "SELECT from_id, to_id FROM payments WHERE id = $1 AND trip_id = $2",
    [paymentId, trip.id],
    "Already removed",
  );
  if (me.role !== "admin" && me.id !== p.from_id && me.id !== p.to_id)
    throw new HttpError(403, "Only the admin or the two people involved can remove this payment");
  await c.query("DELETE FROM payments WHERE id = $1", [paymentId]);
  log("removed a recorded payment");
}
