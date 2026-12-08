import { z } from "zod";
import { body, handle } from "@/lib/server/http";
import { HttpError } from "@/lib/server/errors";
import { ID_PATTERN } from "@/lib/server/ids";
import type { RatePolicy } from "@/lib/server/rateLimit";
import { loadState } from "@/lib/server/repo";
import { computeBalances } from "@/lib/money/balances";

/** The trips list asks once per page view; this leaves room for reloads and several tabs. */
const SUMMARIES_LIMIT: RatePolicy = { name: "summaries", capacity: 30, windowMs: 60_000 };

/** Trips saved on one device: each entry carries the member token stored for that trip. */
const summariesSchema = z.object({
  items: z
    .array(z.object({ tripId: z.string().regex(ID_PATTERN, "is not a trip id"), token: z.string().min(1).max(200) }))
    .max(30),
});

type Item = z.infer<typeof summariesSchema>["items"][number];

/** One trip's headline numbers for the trips list, or a quiet per-trip error (left, deleted, bad token). */
async function summarise({ tripId, token }: Item) {
  try {
    const state = await loadState(tripId, token);
    const { trip, members, expenses, payments, me } = state;
    const myNet = computeBalances(members, expenses, payments).find((b) => b.memberId === me?.id)?.net ?? 0;
    return {
      tripId,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      currency: trip.currency,
      status: trip.status,
      members: members.map((m) => ({ name: m.name })),
      myNet,
    };
  } catch (e) {
    if (e instanceof HttpError) return { tripId, error: e.message };
    throw e;
  }
}

/**
 * POST /api/summaries { items: [{ tripId, token }] } -> { trips: [...] } in the same order.
 * Each token only unlocks its own trip, so a device can never read a trip it has not joined.
 */
export const POST = handle(
  async (req) => {
    const { items } = await body(req, summariesSchema);
    return { trips: await Promise.all(items.map(summarise)) };
  },
  { rateLimit: SUMMARIES_LIMIT },
);
