import type { TravelMode } from "../types";
import { db } from "./db";
import { HttpError } from "./errors";
import { geminiSuggest, guideFor, type Suggestions } from "./guide";
import { getMemberByToken, requireRow } from "./repo";

/** The stop plus how the group gets there, for the suggestion prompt. */
interface StopContextRow {
  name: string;
  suggestions: Suggestions | null;
  prev_name: string | null;
  prev_mode: TravelMode | null;
}

/**
 * Suggestions only (places, food, travel tips) for a stop: cached on the stop, otherwise from
 * Gemini, falling back to the built-in guide. Never used for any money calculation.
 */
export async function suggestForStop(tripId: string, token: string | null, stopId: string, refresh = false): Promise<Suggestions> {
  const c = await db();
  if (!(await getMemberByToken(c, tripId, token))) throw new HttpError(401, "Not a member of this trip");
  const stop = await requireRow<StopContextRow>(
    c,
    `SELECT s.name, s.suggestions, p.name AS prev_name, COALESCE(l.mode, 'car') AS prev_mode
     FROM stops s
     LEFT JOIN LATERAL (
       SELECT id, name FROM stops WHERE trip_id = s.trip_id AND (position, created_at) < (s.position, s.created_at)
       ORDER BY position DESC, created_at DESC LIMIT 1
     ) p ON TRUE
     LEFT JOIN legs l ON l.from_stop_id = p.id AND l.to_stop_id = s.id
     WHERE s.id = $1 AND s.trip_id = $2`,
    [stopId, tripId],
    "Stop not found",
  );
  if (stop.suggestions && !refresh) return stop.suggestions;
  const context = stop.prev_name ? `arriving from ${stop.prev_name} by ${stop.prev_mode}` : "starting point of the trip";
  const out = (await geminiSuggest(stop.name, context)) ?? guideFor(stop.name);
  if (!out)
    throw new HttpError(
      503,
      process.env.GEMINI_API_KEY
        ? "The suggestion service is busy right now. Try again in a minute."
        : "Suggestions are not configured on this server, and this place is not in the built-in guide.",
    );
  await c.query("UPDATE stops SET suggestions = $1 WHERE id = $2", [JSON.stringify(out), stopId]);
  return out;
}
