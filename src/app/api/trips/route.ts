import { handle, body } from "@/lib/server/http";
import { createTripSchema } from "@/lib/server/schemas";
import { createTrip } from "@/lib/server/services";

export const POST = handle(async (req) => {
  const input = await body(req, createTripSchema);
  const r = await createTrip(input);
  return { tripId: r.tripId, memberId: r.memberId, token: r.token, joinCode: r.joinCode };
});
