import { handle } from "@/lib/server/http";
import { createDemoTrip } from "@/lib/server/demo";

/** Every click gives the visitor their own sandbox copy of the sample trip, so evaluators never collide. */
export const POST = handle(async () => createDemoTrip());
