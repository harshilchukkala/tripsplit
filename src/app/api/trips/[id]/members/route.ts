import { mutateWith } from "@/lib/server/http";
import { addMemberSchema } from "@/lib/server/schemas";
import { addMember, joinInstant } from "@/lib/server/services";

/** Admin adds someone who does not have the app yet; they can claim themselves later from the invite link. */
export const POST = mutateWith(addMemberSchema, { admin: true }, async ({ c, trip, log }, input) => {
  const memberId = await addMember(c, trip.id, input.name, input.joinedAt ?? joinInstant(trip.startDate, trip.timezone), {
    leftAt: input.leftAt,
  });
  log(`added ${input.name} to the trip`);
  return { memberId };
});
