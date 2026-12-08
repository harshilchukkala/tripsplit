"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { convertMinor } from "@/lib/money/currency";
import { inactiveReason } from "@/lib/money/eligibility";
import type { Category } from "@/lib/types";
import { useTripCtx, type ExpensePreset } from "../ctx";
import { guessCategory } from "@/lib/categorize";
import {
  expenseBody,
  initialValues,
  occurredInstant,
  openedAt,
  parseAmount,
  participantRows,
  remainingToAssign,
  splitPreview,
  stopAt,
  validateExpense,
  type ExpenseFormValues,
} from "./formModel";
import { useFxRate } from "./useFxRate";

/**
 * State, derived values, validation and submit for the add/edit expense sheet.
 * Participants default to everyone present at the chosen date and time (the late-joiner rule)
 * until people are picked by hand; the stop follows the date the same way.
 */
export function useExpenseForm({ expenseId, preset, onClose }: { expenseId: string | null; preset?: ExpensePreset; onClose: () => void }) {
  const { state, me, isAdmin, closed, mutate } = useTripCtx();
  const toast = useToast();
  const { trip, members, stops } = state;
  const existing = expenseId ? state.expenses.find((e) => e.id === expenseId) : undefined;

  const [values, setValues] = useState(() => initialValues({ existing, meId: me.id, trip, preset }));
  const [opened] = useState(() => (existing ? null : openedAt(values, trip.timezone)));
  const [categoryTouched, setCategoryTouched] = useState(!!existing);
  const [peopleTouched, setPeopleTouched] = useState(!!existing);
  const [stopTouched, setStopTouched] = useState(!!existing || !!preset?.stopId);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);

  const set = (patch: Partial<ExpenseFormValues>) => setValues((v) => ({ ...v, ...patch }));

  const occurredAt = useMemo(() => {
    try {
      return occurredInstant({ date: values.date, time: values.time }, trip.timezone, opened);
    } catch {
      return new Date().toISOString();
    }
  }, [values.date, values.time, trip.timezone, opened]);

  const presentIds = useMemo(() => members.filter((m) => !inactiveReason(m, occurredAt)).map((m) => m.id), [members, occurredAt]);
  const selected = peopleTouched ? values.selected : presentIds;
  const participantIds = members.filter((m) => selected.includes(m.id)).map((m) => m.id);
  const stopId = stopTouched ? values.stopId : stopAt(stops, occurredAt);

  // A live rate is fetched when a foreign currency is picked (kept as typed when editing in the same currency).
  const fxStatus = useFxRate({
    needed: values.currency !== trip.currency && values.currency !== existing?.currency,
    currency: values.currency,
    base: trip.currency,
    onRate: (fx) => set({ fx }),
  });

  const amountMinor = parseAmount(values.amount, values.currency);
  const fxRate = values.currency === trip.currency ? 1 : Number(values.fx);
  const baseAmount = amountMinor && fxRate > 0 ? convertMinor(amountMinor, values.currency, trip.currency, fxRate) : null;
  const preview = splitPreview(values, participantIds, amountMinor, baseAmount);
  const remaining = remainingToAssign(values, participantIds, amountMinor);
  const rows = participantRows({ members, selected, occurredAt, isAdmin, existing, shares: preview.shares });
  const errors = validateExpense({ title: values.title, amountMinor, fxRate, splitError: preview.error, rows, isAdmin, isNew: !existing });

  function setTitle(title: string) {
    const guess = categoryTouched ? null : guessCategory(title);
    set(guess ? { title, category: guess } : { title });
  }
  function setCategory(category: Category) {
    setCategoryTouched(true);
    set({ category });
  }
  function setStop(id: string) {
    setStopTouched(true);
    set({ stopId: id });
  }
  function toggleMember(id: string) {
    setPeopleTouched(true);
    set({ selected: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id] });
  }
  function resetPeople() {
    setPeopleTouched(false);
  }

  async function save() {
    setAttempted(true);
    if (Object.keys(errors).length || !amountMinor || !preview.shares) return;
    setBusy("save");
    const body = expenseBody({ values, amountMinor, fxRate, occurredAt, stopId, participantIds, version: existing?.version });
    try {
      if (existing) await mutate(`/expenses/${existing.id}`, "PUT", body);
      else await mutate("/expenses", "POST", body);
      toast("success", existing ? "Expense updated." : `Added ${body.title}.`);
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not save. Try again.");
      // 409: someone else changed it; the trip has been reloaded, so close and let them reopen.
      if (e instanceof ApiError && e.status === 409) onClose();
      else setBusy(null);
    }
  }

  async function remove() {
    if (!existing) return;
    setBusy("delete");
    try {
      await mutate(`/expenses/${existing.id}`, "DELETE");
      toast("success", "Expense deleted.");
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not delete. Try again.");
      setBusy(null);
    }
  }

  return {
    values,
    set,
    existing,
    readOnly: closed,
    canDelete: !!existing && (isAdmin || existing.createdBy === me.id || existing.paidBy === me.id),
    baseCurrency: trip.currency,
    fxStatus,
    baseAmount,
    amountMinor,
    stopId,
    rows,
    remaining,
    peopleTouched,
    errors: attempted ? errors : {},
    busy,
    setTitle,
    setCategory,
    setStop,
    toggleMember,
    resetPeople,
    save,
    remove,
  };
}

export type ExpenseForm = ReturnType<typeof useExpenseForm>;
