import { mutate, mutateWith } from "@/lib/server/http";
import { expenseSchema } from "@/lib/server/schemas";
import { deleteExpense, saveExpense } from "@/lib/server/services";

/** Replace an expense (optimistic concurrency via `version`). */
export const PUT = mutateWith(expenseSchema, {}, (ctx, input, { eid }) => saveExpense(ctx, input, eid));

/** Delete an expense (admin, payer or whoever added it). */
export const DELETE = mutate({}, (ctx, { eid }) => deleteExpense(ctx, eid));
