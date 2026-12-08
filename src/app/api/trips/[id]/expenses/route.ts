import { mutateWith } from "@/lib/server/http";
import { expenseSchema } from "@/lib/server/schemas";
import { saveExpense } from "@/lib/server/services";

/** Add an expense; shares are computed on the server. */
export const POST = mutateWith(expenseSchema, {}, (ctx, input) => saveExpense(ctx, input));
