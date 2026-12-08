import { body, handle, mutate, tokenOf } from "@/lib/server/http";
import { loadState, writeTx } from "@/lib/server/repo";
import { updateTripSchema } from "@/lib/server/schemas";
import { deleteTrip, updateTrip } from "@/lib/server/services";

type Params = { id: string };

/** Full trip state for a member. */
export const GET = handle<Params>(async (req, { id }) => loadState(id, tokenOf(req)));

/** Admin edits trip settings or closes/reopens the trip; returns the fresh state. */
export const PATCH = handle<Params>(async (req, { id }) => {
  const input = await body(req, updateTripSchema);
  await writeTx(id, tokenOf(req), { admin: true, allowClosed: true }, (ctx) => updateTrip(ctx, input));
  return loadState(id, tokenOf(req));
});

/** Admin deletes the trip and all its data. */
export const DELETE = mutate({ admin: true, allowClosed: true }, deleteTrip);
