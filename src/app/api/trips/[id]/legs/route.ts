import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { legSchema } from "@/lib/server/schemas";
import { HttpError } from "@/lib/server/db";

const LABEL: Record<string, string> = { car: "car/cab", bus: "bus", train: "train", flight: "flight", bike: "bike", walk: "walking", ferry: "ferry", metro: "metro" };

/** Set the travel mode for the journey between two consecutive stops. */
export const PUT = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, legSchema);
  return writeTx(id, tokenOf(req), {}, async ({ c, log }) => {
    const s = await c.query("SELECT id, name FROM stops WHERE trip_id = $1 AND id = ANY($2)", [id, [input.fromStopId, input.toStopId]]);
    if (s.rowCount !== 2) throw new HttpError(409, "One of these stops was removed by someone else");
    await c.query(
      `INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode, notes) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET mode = EXCLUDED.mode, notes = COALESCE($6, legs.notes)`,
      [id, input.fromStopId, input.toStopId, input.mode, input.notes ?? "", input.notes ?? null],
    );
    const name = (sid: string) => s.rows.find((r) => r.id === sid)?.name;
    log(`set ${name(input.fromStopId)} to ${name(input.toStopId)} as ${LABEL[input.mode]}`);
    return { ok: true };
  });
});
