import { createDemoTrip } from "@/lib/server/demo";
import { handle } from "@/lib/server/http";
import { RATE_LIMITS } from "@/lib/server/rateLimit";

/** Every click gives the visitor their own sandbox copy of the sample trip, so evaluators never collide. */
export const POST = handle(async () => createDemoTrip(), { rateLimit: RATE_LIMITS.demo });
