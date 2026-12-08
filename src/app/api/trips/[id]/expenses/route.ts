import { handle, body, tokenOf } from "@/lib/server/http";
import { writeTx } from "@/lib/server/repo";
import { expenseSchema } from "@/lib/server/schemas";
import { saveExpense } from "@/lib/server/services";

export const POST = handle<{ id: string }>(async (req, { id }) => {
  const input = await body(req, expenseSchema);
  return writeTx(id, tokenOf(req), {}, (ctx) => saveExpense(ctx, input));
});
