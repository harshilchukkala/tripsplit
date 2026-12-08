import { mutate, mutateWith } from "@/lib/server/http";
import { updateMemberSchema } from "@/lib/server/schemas";
import { removeMember, updateMember } from "@/lib/server/services";

/** Rename, change role, join or leave time of a member (see updateMember for who may do what). */
export const PATCH = mutateWith(updateMemberSchema, {}, (ctx, input, { mid }) => updateMember(ctx, mid, input));

/** Admin removes a member who has no expenses or payments. */
export const DELETE = mutate({ admin: true }, (ctx, { mid }) => removeMember(ctx, mid));
