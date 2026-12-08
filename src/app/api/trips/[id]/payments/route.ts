import { mutateWith } from "@/lib/server/http";
import { paymentSchema } from "@/lib/server/schemas";
import { recordPayment } from "@/lib/server/services";

/** Record a settle-up payment (works on closed trips too, that is when people pay each other back). */
export const POST = mutateWith(paymentSchema, { allowClosed: true }, recordPayment);
