import { handle, tokenOf } from "@/lib/server/http";
import { tripRevision } from "@/lib/server/services";

/** Cheap polling endpoint: clients refetch the full state only when `rev` changes. */
export const GET = handle<{ id: string }>(async (req, { id }) => tripRevision(id, tokenOf(req)));
