import { body, handle } from "@/lib/server/http";
import { RATE_LIMITS } from "@/lib/server/rateLimit";
import { joinSchema } from "@/lib/server/schemas";
import { joinPreview, joinTrip } from "@/lib/server/services";

type Params = { code: string };

/** Invite preview: trip basics and the people who can still be claimed. */
export const GET = handle<Params>(async (_req, { code }) => joinPreview(code), { rateLimit: RATE_LIMITS.joinLookup });

/** Join as a new member or claim a placeholder; returns the new member token once. */
export const POST = handle<Params>(async (req, { code }) => joinTrip(code, await body(req, joinSchema)), { rateLimit: RATE_LIMITS.join });
