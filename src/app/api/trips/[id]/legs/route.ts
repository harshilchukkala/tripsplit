import { mutateWith } from "@/lib/server/http";
import { legSchema } from "@/lib/server/schemas";
import { setLeg } from "@/lib/server/services";

/** Set the travel mode for the journey between two consecutive stops. */
export const PUT = mutateWith(legSchema, {}, setLeg);
