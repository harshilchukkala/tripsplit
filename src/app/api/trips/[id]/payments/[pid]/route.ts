import { mutate } from "@/lib/server/http";
import { deletePayment } from "@/lib/server/services";

/** Remove a recorded payment. */
export const DELETE = mutate({ allowClosed: true }, (ctx, { pid }) => deletePayment(ctx, pid));
