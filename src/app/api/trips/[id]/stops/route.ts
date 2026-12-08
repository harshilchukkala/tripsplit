import { mutateWith } from "@/lib/server/http";
import { createStopSchema } from "@/lib/server/schemas";
import { insertStop } from "@/lib/server/services";

/** Add a stop anywhere in the route (after `afterStopId`, first with null, last when omitted). */
export const POST = mutateWith(createStopSchema, {}, insertStop);
