import { handle, body, tokenOf } from "@/lib/server/http";
import { loadState, writeTx } from "@/lib/server/repo";
import { updateTripSchema } from "@/lib/server/schemas";
import { HttpError } from "@/lib/server/db";

export const GET = handle<{ id: string }>(async (req, { id }) => loadState(id, tokenOf(req)));

export const PATCH = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, updateTripSchema);
  await writeTx(id, tokenOf(req), { admin: true, allowClosed: true }, async ({ c, trip, log }) => {
    if (trip.status === "closed" && input.status !== "active") throw new HttpError(409, "Reopen the trip before changing its settings");
    const start = input.startDate ?? trip.startDate;
    const end = input.endDate ?? trip.endDate;
    if (end < start) throw new HttpError(400, "End date must be on or after the start date");
    if (input.currency && input.currency !== trip.currency) {
      const r = await c.query("SELECT 1 FROM expenses WHERE trip_id = $1 AND deleted_at IS NULL LIMIT 1", [id]);
      if (r.rowCount) throw new HttpError(409, "The base currency cannot change once expenses exist");
    }
    await c.query(
      `UPDATE trips SET name = COALESCE($2, name), description = COALESCE($3, description), start_date = $4, end_date = $5,
       currency = COALESCE($6, currency), timezone = COALESCE($7, timezone),
       budget = CASE WHEN $8::boolean THEN $9::bigint ELSE budget END,
       status = COALESCE($10, status),
       closed_at = CASE WHEN $10 = 'closed' THEN now() WHEN $10 = 'active' THEN NULL ELSE closed_at END
       WHERE id = $1`,
      [id, input.name ?? null, input.description ?? null, start, end, input.currency ?? null, input.timezone ?? null,
       input.budget !== undefined, input.budget ?? null, input.status ?? null],
    );
    if (input.status === "closed" && trip.status !== "closed") log("closed the trip and generated the settlement");
    else if (input.status === "active" && trip.status === "closed") log("reopened the trip");
    else log("updated trip settings");
  });
  return loadState(id, tokenOf(req));
});

export const DELETE = handle<{ id: string }>(async (req, { id }) => {
  await writeTx(id, tokenOf(req), { admin: true, allowClosed: true }, async ({ c }) => {
    await c.query("DELETE FROM trips WHERE id = $1", [id]);
  });
  return { ok: true };
});
