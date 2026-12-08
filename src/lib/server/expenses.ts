import type { Expense, Member } from "../types";
import { convertMinor } from "../money/currency";
import { inactiveReason } from "../money/eligibility";
import { computeShares } from "../money/split";
import type { Db } from "./db";
import { HttpError } from "./errors";
import { newId } from "./ids";
import { loadExpenses, loadMembers, requireRow, type WriteCtx } from "./repo";
import type { ExpenseInput } from "./schemas";

/** One stored share of an expense. */
export interface SplitRow {
  expenseId: string;
  memberId: string;
  weight: number;
  share: number;
}

/** Inserts any number of expense splits (across expenses) in a single statement. */
export async function insertSplits(c: Db, rows: SplitRow[]): Promise<void> {
  if (!rows.length) return;
  await c.query(
    `INSERT INTO expense_splits (expense_id, member_id, weight, share)
     SELECT * FROM unnest($1::text[], $2::text[], $3::numeric[], $4::bigint[])`,
    [rows.map((r) => r.expenseId), rows.map((r) => r.memberId), rows.map((r) => r.weight), rows.map((r) => r.share)],
  );
}

/** Loads the expense being edited and enforces optimistic concurrency on `version`. */
async function loadForEdit(c: Db, tripId: string, expenseId: string, version: number | undefined): Promise<Expense> {
  const [old] = await loadExpenses(c, tripId, [expenseId]);
  if (!old) throw new HttpError(404, "This expense was deleted by someone else");
  if (version !== undefined && version !== old.version)
    throw new HttpError(
      409,
      "Someone else edited this expense while you were editing. Their version is now shown; reapply your change.",
      old,
    );
  return old;
}

/**
 * Late-joiner / early-leaver rule: only an admin may include someone who was not active when the
 * expense happened. People already on the expense (an edit) may stay.
 */
function assertEligible(input: ExpenseInput, byId: Map<string, Member>, me: Member, previous: Set<string>): void {
  if (me.role === "admin") return;
  for (const s of input.splits) {
    const member = byId.get(s.memberId);
    const why = member ? inactiveReason(member, input.occurredAt) : null;
    if (why && !previous.has(s.memberId)) throw new HttpError(403, `${why}. Only a Trip Admin can include them explicitly.`);
  }
}

/** A stop id from the client, or null when it is empty or not a stop of this trip. */
async function validStopId(c: Db, tripId: string, stopId: string | null | undefined): Promise<string | null> {
  if (!stopId) return null;
  const r = await c.query("SELECT 1 FROM stops WHERE id = $1 AND trip_id = $2", [stopId, tripId]);
  return r.rowCount ? stopId : null;
}

/**
 * Creates or (with `existingId`) replaces an expense and its splits. Converts foreign amounts to the
 * trip currency and computes exact integer shares that always add up to the converted total.
 */
export async function saveExpense(ctx: WriteCtx, input: ExpenseInput, existingId?: string): Promise<{ id: string }> {
  const { c, trip, me } = ctx;
  const members = await loadMembers(c, trip.id);
  const byId = new Map(members.map((m) => [m.id, m]));
  const payer = byId.get(input.paidBy);
  if (!payer) throw new HttpError(400, "The payer is not part of this trip");
  if (input.splits.some((s) => !byId.has(s.memberId))) throw new HttpError(400, "Someone in the split is not part of this trip");
  const stopId = await validStopId(c, trip.id, input.stopId);
  const old = existingId ? await loadForEdit(c, trip.id, existingId, input.version) : undefined;
  assertEligible(input, byId, me, new Set(old?.splits.map((s) => s.memberId)));

  const currency = (input.currency ?? trip.currency).toUpperCase();
  const fxRate = currency === trip.currency ? 1 : input.fxRate;
  if (!fxRate) throw new HttpError(400, `Enter an exchange rate from ${currency} to ${trip.currency}`);
  const baseAmount = convertMinor(input.amount, currency, trip.currency, fxRate);
  // Keep a stable order (join order) so rounding remainders are deterministic.
  const order = new Map(members.map((m, i) => [m.id, i]));
  const entries = [...input.splits].sort((a, b) => (order.get(a.memberId) ?? 0) - (order.get(b.memberId) ?? 0));
  const shares = computeShares(input.splitType, input.amount, baseAmount, entries, currency);

  const id = existingId ?? newId("e_");
  const values = [
    input.title,
    input.amount,
    currency,
    fxRate,
    baseAmount,
    input.category,
    input.occurredAt,
    input.paidBy,
    input.splitType,
    input.isFixed,
    stopId,
    input.notes,
    id,
  ];
  if (existingId) {
    await c.query(
      `UPDATE expenses SET title=$1, amount=$2, currency=$3, fx_rate=$4, base_amount=$5, category=$6, occurred_at=$7, paid_by=$8,
         split_type=$9, is_fixed=$10, stop_id=$11, notes=$12, version = version + 1
       WHERE id = $13`,
      values,
    );
    await c.query("DELETE FROM expense_splits WHERE expense_id = $1", [id]);
  } else {
    await c.query(
      `INSERT INTO expenses (title, amount, currency, fx_rate, base_amount, category, occurred_at, paid_by, split_type, is_fixed, stop_id, notes, id, trip_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [...values, trip.id, me.id],
    );
  }
  await insertSplits(
    c,
    shares.map((s) => ({ expenseId: id, ...s })),
  );
  ctx.log(existingId ? `edited "${input.title}"` : `added "${input.title}" paid by ${payer.name}`);
  return { id };
}

/** Deletes an expense. Allowed for the admin, the payer and whoever added it. */
export async function deleteExpense({ c, trip, me, log }: WriteCtx, expenseId: string): Promise<void> {
  const e = await requireRow<{ title: string; created_by: string | null; paid_by: string }>(
    c,
    "SELECT title, created_by, paid_by FROM expenses WHERE id = $1 AND trip_id = $2",
    [expenseId, trip.id],
    "Already deleted",
  );
  if (me.role !== "admin" && e.created_by !== me.id && e.paid_by !== me.id)
    throw new HttpError(403, "Only the admin, the payer or whoever added it can delete this expense");
  await c.query("DELETE FROM expenses WHERE id = $1", [expenseId]);
  log(`deleted "${e.title}"`);
}
