"use client";

import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { convertMinor } from "@/lib/money/currency";
import { inactiveReason } from "@/lib/money/eligibility";
import type { Category, Member } from "@/lib/types";
import { useTripCtx, type ExpensePreset } from "../ctx";
import { guessCategory } from "@/lib/categorize";
import {
  initialValues,
  occurredInstant,
  openedAt,
  parseAmount,
  parseWeight,
  remainingToAssign,
  splitPreview,
  stopAt,
  type ExpenseFormValues,
} from "./formModel";

/** One row of the "split between" list. */
export interface ParticipantRow {
  member: Member;
  included: boolean;
  /** Why this person is greyed out (joined later / had left), or null. */
  reason: string | null;
  /** Inactive and only an admin may include them. */
  locked: boolean;
  /** Live share in the base currency, when computable. */
  share: number | undefined;
}

export type FormErrors = Partial<Record<"title" | "amount" | "fx" | "split", string>>;

/** Live exchange-rate lookup result for one currency. */
type FxLookup = { currency: string; ok: boolean };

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
  const [fxLookup, setFxLookup] = useState<FxLookup | null>(null);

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

  // Fetch a live rate when a foreign currency is picked (kept as typed when editing in the same currency).
  const needsRate = values.currency !== trip.currency && values.currency !== existing?.currency;
  useEffect(() => {
    if (!needsRate) return;
    let cancelled = false;
    const currency = values.currency;
    api<{ rate?: number }>(`/api/fx?from=${encodeURIComponent(currency)}&to=${encodeURIComponent(trip.currency)}`)
      .then((d) => {
        if (cancelled) return;
        const ok = typeof d.rate === "number" && d.rate > 0;
        if (ok) setValues((v) => ({ ...v, fx: String(+(d.rate as number).toFixed(6)) }));
        setFxLookup({ currency, ok });
      })
      .catch(() => !cancelled && setFxLookup({ currency, ok: false }));
    return () => {
      cancelled = true;
    };
  }, [needsRate, values.currency, trip.currency]);
  const fxStatus: "none" | "loading" | "live" | "manual" = !needsRate
    ? "none"
    : fxLookup?.currency !== values.currency
      ? "loading"
      : fxLookup.ok
        ? "live"
        : "manual";

  const amountMinor = parseAmount(values.amount, values.currency);
  const fxRate = values.currency === trip.currency ? 1 : Number(values.fx);
  const baseAmount = amountMinor && fxRate > 0 ? convertMinor(amountMinor, values.currency, trip.currency, fxRate) : null;
  const preview = splitPreview(values, participantIds, amountMinor, baseAmount);
  const remaining = remainingToAssign(values, participantIds, amountMinor);

  const rows: ParticipantRow[] = members.map((m) => {
    const reason = inactiveReason(m, occurredAt);
    const wasIncluded = !!existing?.splits.some((s) => s.memberId === m.id);
    return {
      member: m,
      included: selected.includes(m.id),
      reason,
      locked: !!reason && !isAdmin && !wasIncluded,
      share: preview.shares?.get(m.id),
    };
  });

  const errors: FormErrors = {};
  if (!values.title.trim()) errors.title = "Add a short description, like Dinner at Tapri.";
  if (!amountMinor) errors.amount = "Enter an amount above zero.";
  if (!(fxRate > 0)) errors.fx = "Enter the exchange rate, or switch back to the trip currency.";
  const outsider = rows.find((r) => r.included && r.reason && !isAdmin && !existing);
  if (preview.error) errors.split = preview.error;
  else if (outsider) errors.split = `${outsider.member.name} was not on the trip at that time. Only an admin can include them.`;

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
    const body = {
      title: values.title.trim(),
      amount: amountMinor,
      currency: values.currency,
      fxRate,
      category: values.category,
      occurredAt,
      paidBy: values.paidBy,
      splitType: values.splitType,
      isFixed: values.isFixed,
      stopId: stopId || null,
      notes: values.notes,
      version: existing?.version,
      splits: participantIds.map((id) => ({ memberId: id, weight: parseWeight(values.splitType, values.weights[id], values.currency) })),
    };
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
