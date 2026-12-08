import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx, mapStop } from "@/lib/server/repo";
import { updateStopSchema } from "@/lib/server/schemas";
import { deleteStop, moveStop } from "@/lib/server/services";
import { HttpError } from "@/lib/server/db";

export const PATCH = handle<{ id: string; sid: string }>(async (req, { id, sid }) => {
  const input = await body(req, updateStopSchema);
  return writeTx(id, tokenOf(req), {}, async (ctx) => {
    const { c, log } = ctx;
    const r = await c.query("SELECT * FROM stops WHERE id = $1 AND trip_id = $2", [sid, id]);
    if (!r.rows[0]) throw new HttpError(404, "This stop was removed by someone else");
    const cur = mapStop(r.rows[0]);
    if (input.moveAfter !== undefined) {
      await moveStop(ctx, sid, input.moveAfter);
      log(`moved ${cur.name} in the route`);
      return { ok: true };
    }
    if (input.version !== undefined && input.version !== cur.version)
      throw new HttpError(409, `Someone else just edited ${cur.name}. Their changes are now shown; please reapply yours.`, cur);
    const pick = <K extends keyof typeof input>(k: K, fallback: unknown) => (input[k] === undefined ? fallback : input[k]);
    const nameChanged = input.name !== undefined && input.name !== cur.name;
    if (nameChanged && input.lat === undefined) {
      input.lat = null;
      input.lng = null;
    }
    await c.query(
      `UPDATE stops SET name = $2, lat = $3, lng = $4, arrive_at = $5, depart_at = $6, stay_minutes = $7, notes = $8,
       suggestions = CASE WHEN $9::boolean THEN NULL ELSE suggestions END, version = version + 1 WHERE id = $1`,
      [sid, pick("name", cur.name), pick("lat", cur.lat), pick("lng", cur.lng), pick("arriveAt", cur.arriveAt), pick("departAt", cur.departAt),
       pick("stayMinutes", cur.stayMinutes), pick("notes", cur.notes), nameChanged],
    );
    log(nameChanged ? `renamed ${cur.name} to ${input.name}` : `updated details for ${cur.name}`);
    return { ok: true };
  });
});

export const DELETE = handle<{ id: string; sid: string }>(async (req, { id, sid }) =>
  writeTx(id, tokenOf(req), {}, async (ctx) => {
    await deleteStop(ctx, sid);
    return { ok: true };
  }),
);
