import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { createStopSchema } from "@/lib/server/schemas";
import { insertStop } from "@/lib/server/services";

export const POST = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, createStopSchema);
  return writeTx(id, tokenOf(req), {}, (ctx) => insertStop(ctx, input));
});
