"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { Button, Field, Input, Select, Sheet } from "@/components/ui";
import { fmtShortDate } from "@/lib/time";
import { useTripCtx, type ExpensePreset } from "../ctx";
import { AmountField } from "./AmountField";
import { CategoryPicker } from "./CategoryPicker";
import { MoreOptions } from "./MoreOptions";
import { SplitEditor } from "./SplitEditor";
import { useExpenseForm, type ExpenseForm } from "./useExpenseForm";

/** Add or edit an expense. Remounts per expense so the form always starts from fresh values. */
export function ExpenseSheet({
  open,
  expenseId,
  preset,
  onClose,
}: {
  open: boolean;
  expenseId: string | null;
  preset?: ExpensePreset;
  onClose: () => void;
}) {
  if (!open) return null;
  return <ExpenseFormSheet key={expenseId ?? "new"} expenseId={expenseId} preset={preset} onClose={onClose} />;
}

/** Save / delete actions. Delete asks once more inline instead of a browser dialog. */
function Footer({ form }: { form: ExpenseForm }) {
  const [confirming, setConfirming] = useState(false);
  const { readOnly, canDelete, existing, busy, save, remove } = form;

  if (readOnly) {
    return (
      <p className="flex min-h-11 items-center gap-2 text-sm text-muted">
        <Lock className="size-4" strokeWidth={1.5} aria-hidden /> This trip is closed. An admin can reopen it to edit expenses.
      </p>
    );
  }
  if (confirming) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-ink">Delete this expense? Balances update for everyone.</p>
        <Button variant="ghost" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
        <Button variant="danger" onClick={remove} loading={busy === "delete"}>
          Delete
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      {canDelete && (
        <Button variant="ghost" className="text-owe" onClick={() => setConfirming(true)}>
          Delete
        </Button>
      )}
      <Button size="lg" className="ml-auto min-w-36" onClick={save} loading={busy === "save"}>
        {existing ? "Save changes" : "Add expense"}
      </Button>
    </div>
  );
}

function ExpenseFormSheet({ expenseId, preset, onClose }: { expenseId: string | null; preset?: ExpensePreset; onClose: () => void }) {
  const { state, me, member } = useTripCtx();
  const form = useExpenseForm({ expenseId, preset, onClose });
  const { values, set, existing, readOnly, errors, setTitle, setCategory } = form;
  const title = readOnly ? "Expense" : existing ? "Edit expense" : values.isFixed ? "Add a fixed cost" : "Add expense";

  return (
    <Sheet open onClose={onClose} title={title} wide footer={<Footer form={form} />}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          form.save();
        }}
      >
        <fieldset disabled={readOnly} className="space-y-6">
          <AmountField form={form} autoFocus={!existing && !readOnly} />

          <Field label="Description" error={errors.title}>
            {(p) => (
              <Input
                {...p}
                value={values.title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Dinner at Tapri, Jaipur"
              />
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto]">
            <Field label="Paid by">
              {(p) => (
                <Select {...p} value={values.paidBy} onChange={(e) => set({ paidBy: e.target.value })}>
                  {state.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === me.id ? `${m.name} (you)` : m.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Date">
              {(p) => (
                <Input {...p} type="date" value={values.date} onChange={(e) => set({ date: e.target.value })} className="w-full sm:w-40" />
              )}
            </Field>
            <Field label="Time">
              {(p) => (
                <Input {...p} type="time" value={values.time} onChange={(e) => set({ time: e.target.value })} className="w-full sm:w-28" />
              )}
            </Field>
          </div>

          <CategoryPicker value={values.category} onChange={setCategory} />
          <SplitEditor form={form} />
          <MoreOptions form={form} />

          {existing && (
            <p className="text-xs text-muted">
              Added by {member(existing.createdBy ?? "")?.name ?? "someone"} on {fmtShortDate(existing.createdAt, state.trip.timezone)}
              {existing.isFixed && " · fixed cost"}
            </p>
          )}
          {/* Enter in any field submits. */}
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </fieldset>
      </form>
    </Sheet>
  );
}
