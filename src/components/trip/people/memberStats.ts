import { CATEGORIES, type Category, type Expense } from "@/lib/types";

/** A member's share of expenses per category (base minor units), largest first, zero categories left out. */
export function categoryShares(expenses: Expense[], memberId: string): { category: Category; amount: number }[] {
  const totals = new Map<Category, number>(CATEGORIES.map((c) => [c, 0]));
  for (const e of expenses) {
    const share = e.splits.find((s) => s.memberId === memberId)?.share ?? 0;
    if (share) totals.set(e.category, (totals.get(e.category) ?? 0) + share);
  }
  return [...totals.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export interface Involvement {
  expense: Expense;
  /** Their share of the expense (base minor units), 0 if they only paid. */
  share: number;
  paid: boolean;
}

/** Expenses a member paid for or shares in, newest first. */
export function expensesInvolving(expenses: Expense[], memberId: string): Involvement[] {
  return expenses
    .map((expense) => ({
      expense,
      share: expense.splits.find((s) => s.memberId === memberId)?.share ?? 0,
      paid: expense.paidBy === memberId,
    }))
    .filter((x) => x.paid || x.share > 0)
    .sort((a, b) => Date.parse(b.expense.occurredAt) - Date.parse(a.expense.occurredAt));
}
