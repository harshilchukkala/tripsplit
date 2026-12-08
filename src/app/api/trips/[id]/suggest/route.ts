import { z } from "zod";
import { handle, body, tokenOf } from "@/lib/server/http";
import { db, HttpError } from "@/lib/server/db";
import { getMemberByToken, loadStops } from "@/lib/server/repo";
import { geminiSuggest, guideFor } from "@/lib/server/guide";

const schema = z.object({ stopId: z.string(), refresh: z.boolean().optional() });

/** Suggestions only (places, food, travel tips). Never used for any money calculation. */
export const POST = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, schema);
  const c = await db();
  if (!(await getMemberByToken(c, id, tokenOf(req)))) throw new HttpError(401, "Not a member of this trip");
  const r = await c.query("SELECT name, suggestions FROM stops WHERE id = $1 AND trip_id = $2", [input.stopId, id]);
  if (!r.rows[0]) throw new HttpError(404, "Stop not found");
  if (r.rows[0].suggestions && !input.refresh) return r.rows[0].suggestions;
  const stops = await loadStops(c, id);
  const i = stops.findIndex((s) => s.id === input.stopId);
  const prev = stops[i - 1];
  let mode = "";
  if (prev) {
    const l = await c.query("SELECT mode FROM legs WHERE from_stop_id = $1 AND to_stop_id = $2", [prev.id, input.stopId]);
    mode = l.rows[0]?.mode ?? "car";
  }
  const context = prev ? `arriving from ${prev.name} by ${mode}` : "starting point of the trip";
  const out = (await geminiSuggest(r.rows[0].name, context)) ?? guideFor(r.rows[0].name);
  if (!out)
    throw new HttpError(503, process.env.GEMINI_API_KEY ? "The AI service is busy right now. Try again in a minute." : "AI suggestions are not configured on this server, and this place is not in the built-in guide.");
  await c.query("UPDATE stops SET suggestions = $1 WHERE id = $2", [JSON.stringify(out), input.stopId]);
  return out;
});
