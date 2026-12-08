import type { PoolClient } from "pg";
import type { Stop, TravelMode } from "../types";
import { HttpError } from "./errors";
import { newId } from "./ids";
import { loadStops, mapStop, requireRow, type WriteCtx } from "./repo";
import type { StopRow } from "./rows";
import { applyPatch } from "./patch";
import type { CreateStopInput, LegInput, UpdateStopInput } from "./schemas";

/** Spacing between stop positions; inserts take the midpoint so reordering touches one row. */
export const STOP_POSITION_GAP = 1024;
/** Below this gap between neighbours, midpoints lose precision and the route is renumbered. */
const MIN_POSITION_GAP = 1e-6;
const DEFAULT_MODE: TravelMode = "car";

/** How each travel mode reads in the activity feed. */
const MODE_LABEL: Record<TravelMode, string> = {
  car: "car/cab",
  bus: "bus",
  train: "train",
  flight: "flight",
  bike: "bike",
  walk: "walking",
  ferry: "ferry",
  metro: "metro",
};

/** Rewrites every position to an even GAP spacing in one statement. */
async function renumber(c: PoolClient, stops: Stop[]): Promise<Stop[]> {
  const renumbered = stops.map((s, i) => ({ ...s, position: (i + 1) * STOP_POSITION_GAP }));
  await c.query("UPDATE stops s SET position = v.position FROM unnest($1::text[], $2::float8[]) AS v(id, position) WHERE s.id = v.id", [
    renumbered.map((s) => s.id),
    renumbered.map((s) => s.position),
  ]);
  return renumbered;
}

/**
 * Position for a stop placed right after `afterId` (null = first, undefined = last) in the
 * ordered `stops`, plus its new neighbours.
 */
async function slot(c: PoolClient, stops: Stop[], afterId: string | null | undefined) {
  let idx: number; // index the new stop will take
  if (afterId === undefined) idx = stops.length;
  else if (afterId === null) idx = 0;
  else {
    const i = stops.findIndex((s) => s.id === afterId);
    if (i < 0) throw new HttpError(409, "The stop you picked was removed by someone else. Refresh and try again.");
    idx = i + 1;
  }
  let prev = stops[idx - 1];
  let next = stops[idx];
  if (prev && next && next.position - prev.position < MIN_POSITION_GAP) {
    const renumbered = await renumber(c, stops);
    prev = renumbered[idx - 1];
    next = renumbered[idx];
  }
  const pos =
    prev && next
      ? (prev.position + next.position) / 2
      : prev
        ? prev.position + STOP_POSITION_GAP
        : next
          ? next.position - STOP_POSITION_GAP
          : STOP_POSITION_GAP;
  return { pos, prev: prev ?? null, next: next ?? null };
}

/** Links a stop into the route between prev and next, inheriting the old prev->next travel mode. */
async function linkIn(c: PoolClient, tripId: string, id: string, prev: Stop | null, next: Stop | null): Promise<void> {
  const pairs: [string, string][] = [];
  if (prev) pairs.push([prev.id, id]);
  if (next) pairs.push([id, next.id]);
  if (!pairs.length) return;
  const from = pairs.map(([f]) => f);
  const to = pairs.map(([, t]) => t);
  await c.query(
    `INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode)
     SELECT $1, f, t, COALESCE((SELECT mode FROM legs WHERE from_stop_id = $4 AND to_stop_id = $5), $6)
     FROM unnest($2::text[], $3::text[]) AS x(f, t)
     ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING`,
    [tripId, from, to, prev?.id ?? null, next?.id ?? null, DEFAULT_MODE],
  );
}

/** Before a stop leaves its slot, joins its neighbours with the mode used to reach (or leave) it. */
async function unlink(c: PoolClient, tripId: string, stops: Stop[], id: string): Promise<void> {
  const i = stops.findIndex((s) => s.id === id);
  const prev = stops[i - 1];
  const next = stops[i + 1];
  if (i < 0 || !prev || !next) return;
  await c.query(
    `INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode)
     VALUES ($1, $2, $3, COALESCE(
       (SELECT mode FROM legs WHERE from_stop_id = $2 AND to_stop_id = $4),
       (SELECT mode FROM legs WHERE from_stop_id = $4 AND to_stop_id = $3),
       $5))
     ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING`,
    [tripId, prev.id, next.id, id, DEFAULT_MODE],
  );
}

/** Inserts a stop after `afterStopId` (null = first, omitted = last) and links it into the route. */
export async function insertStop(ctx: WriteCtx, input: CreateStopInput): Promise<{ id: string }> {
  const { c, trip } = ctx;
  const { pos, prev, next } = await slot(c, await loadStops(c, trip.id), input.afterStopId);
  const id = newId("s_");
  await c.query(
    `INSERT INTO stops (id, trip_id, name, position, lat, lng, arrive_at, depart_at, stay_minutes, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      id,
      trip.id,
      input.name,
      pos,
      input.lat ?? null,
      input.lng ?? null,
      input.arriveAt ?? null,
      input.departAt ?? null,
      input.stayMinutes ?? null,
      input.notes ?? "",
    ],
  );
  await linkIn(c, trip.id, id, prev, next);
  ctx.log(prev && next ? `added stop ${input.name} between ${prev.name} and ${next.name}` : `added stop ${input.name}`);
  return { id };
}

/** Moves a stop to just after `afterId` (null = first), keeping the route connected. */
export async function moveStop(ctx: WriteCtx, id: string, afterId: string | null): Promise<void> {
  const { c, trip } = ctx;
  const stops = await loadStops(c, trip.id);
  await unlink(c, trip.id, stops, id);
  const { pos, prev, next } = await slot(
    c,
    stops.filter((s) => s.id !== id),
    afterId,
  );
  await c.query("UPDATE stops SET position = $1, version = version + 1 WHERE id = $2", [pos, id]);
  await linkIn(c, trip.id, id, prev, next);
}

/** Deletes a stop (a route keeps at least two) and joins its neighbours. */
export async function deleteStop(ctx: WriteCtx, id: string): Promise<void> {
  const { c, trip } = ctx;
  const stops = await loadStops(c, trip.id);
  const stop = stops.find((s) => s.id === id);
  if (!stop) throw new HttpError(404, "Stop already removed");
  if (stops.length <= 2) throw new HttpError(400, "A route needs at least an origin and a destination");
  await unlink(c, trip.id, stops, id);
  await c.query("DELETE FROM stops WHERE id = $1", [id]);
  ctx.log(`removed stop ${stop.name}`);
}

/** A stop's details after an edit. A new name without new coordinates drops the old map pin. */
function nextStopDetails(cur: Stop, input: UpdateStopInput, nameChanged: boolean) {
  const { name, lat, lng, arriveAt, departAt, stayMinutes, notes } = cur;
  const next = applyPatch({ name, lat, lng, arriveAt, departAt, stayMinutes, notes }, input);
  if (nameChanged && input.lat === undefined) return { ...next, lat: null, lng: null };
  return next;
}

/**
 * Edits a stop's details, or moves it when `moveAfter` is present. Uses optimistic concurrency:
 * a stale `version` returns 409 with the current stop. Renaming clears coordinates (unless new
 * ones are sent) and cached suggestions.
 */
export async function updateStop(ctx: WriteCtx, stopId: string, input: UpdateStopInput): Promise<void> {
  const { c, trip, log } = ctx;
  const row = await requireRow<StopRow>(
    c,
    "SELECT * FROM stops WHERE id = $1 AND trip_id = $2",
    [stopId, trip.id],
    "This stop was removed by someone else",
  );
  const cur = mapStop(row);
  if (input.moveAfter !== undefined) {
    await moveStop(ctx, stopId, input.moveAfter);
    log(`moved ${cur.name} in the route`);
    return;
  }
  if (input.version !== undefined && input.version !== cur.version)
    throw new HttpError(409, `Someone else just edited ${cur.name}. Their changes are now shown; please reapply yours.`, cur);
  const nameChanged = input.name !== undefined && input.name !== cur.name;
  const next = nextStopDetails(cur, input, nameChanged);
  await c.query(
    `UPDATE stops SET name = $2, lat = $3, lng = $4, arrive_at = $5, depart_at = $6, stay_minutes = $7, notes = $8,
       suggestions = CASE WHEN $9::boolean THEN NULL ELSE suggestions END, version = version + 1
     WHERE id = $1`,
    [stopId, next.name, next.lat, next.lng, next.arriveAt, next.departAt, next.stayMinutes, next.notes, nameChanged],
  );
  log(nameChanged ? `renamed ${cur.name} to ${input.name}` : `updated details for ${cur.name}`);
}

/** Sets the travel mode (and optional notes) for the journey between two stops. */
export async function setLeg({ c, trip, log }: WriteCtx, input: LegInput): Promise<void> {
  const stops = await c.query<{ id: string; name: string }>("SELECT id, name FROM stops WHERE trip_id = $1 AND id = ANY($2)", [
    trip.id,
    [input.fromStopId, input.toStopId],
  ]);
  if (stops.rowCount !== 2) throw new HttpError(409, "One of these stops was removed by someone else");
  await c.query(
    `INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode, notes) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET mode = EXCLUDED.mode, notes = COALESCE($6, legs.notes)`,
    [trip.id, input.fromStopId, input.toStopId, input.mode, input.notes ?? "", input.notes ?? null],
  );
  const name = (id: string) => stops.rows.find((r) => r.id === id)?.name;
  log(`set ${name(input.fromStopId)} to ${name(input.toStopId)} as ${MODE_LABEL[input.mode]}`);
}
