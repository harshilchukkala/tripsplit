import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { addMemberSchema } from "@/lib/server/schemas";
import { addMember, joinInstant } from "@/lib/server/services";

/** Admin adds someone who does not have the app yet; they can claim themselves later from the invite link. */
export const POST = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, addMemberSchema);
  return writeTx(id, tokenOf(req), { admin: true }, async ({ c, trip, log }) => {
    const memberId = await addMember(c, id, input.name, input.joinedAt ?? joinInstant(trip.startDate, trip.timezone), { leftAt: input.leftAt });
    log(`added ${input.name} to the trip`);
    return { memberId };
  });
});
