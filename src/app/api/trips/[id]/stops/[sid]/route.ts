import { mutate, mutateWith } from "@/lib/server/http";
import { updateStopSchema } from "@/lib/server/schemas";
import { deleteStop, updateStop } from "@/lib/server/services";

/** Edit a stop's details, or reorder it with `moveAfter`. */
export const PATCH = mutateWith(updateStopSchema, {}, (ctx, input, { sid }) => updateStop(ctx, sid, input));

/** Remove a stop and reconnect its neighbours. */
export const DELETE = mutate({}, (ctx, { sid }) => deleteStop(ctx, sid));
