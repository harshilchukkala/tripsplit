import { body, handle } from "@/lib/server/http";
import { RATE_LIMITS } from "@/lib/server/rateLimit";
import { createTripSchema } from "@/lib/server/schemas";
import { createTrip } from "@/lib/server/services";

/** Creates a trip; the creator becomes Trip Admin and gets their member token once. */
export const POST = handle(
  async (req) => {
    const { tripId, memberId, token, joinCode } = await createTrip(await body(req, createTripSchema));
    return { tripId, memberId, token, joinCode };
  },
  { rateLimit: RATE_LIMITS.createTrip },
);
