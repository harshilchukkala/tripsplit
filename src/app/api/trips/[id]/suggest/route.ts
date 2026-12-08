import { body, handle, tokenOf } from "@/lib/server/http";
import { RATE_LIMITS } from "@/lib/server/rateLimit";
import { suggestSchema } from "@/lib/server/schemas";
import { suggestForStop } from "@/lib/server/services";

/** Suggestions only (places, food, travel tips) for a stop. Never used for any money calculation. */
export const POST = handle<{ id: string }>(
  async (req, { id }) => {
    const { stopId, refresh } = await body(req, suggestSchema);
    return suggestForStop(id, tokenOf(req), stopId, refresh);
  },
  { rateLimit: RATE_LIMITS.suggest },
);
