"use client";

import { useState } from "react";
import { Button, Field, Input, Select, Sheet, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { fromMinor, toMinor } from "@/lib/money/currency";
import type { Transfer } from "@/lib/money/settle";
import { useTripCtx } from "../ctx";

type Errors = Partial<Record<"to" | "amount", string>>;

/** Record a settle-up payment between two people (full or partial). */
export function PaymentSheet({ preset, onClose }: { preset: Partial<Transfer>; onClose: () => void }) {
  const { state, me, mutate, money } = useTripCtx();
  const toast = useToast();
  const { members, trip } = state;
  const [from, setFrom] = useState(preset.from ?? me.id);
  const [to, setTo] = useState(preset.to ?? members.find((m) => m.id !== from)?.id ?? "");
  const [amount, setAmount] = useState(preset.amount ? String(fromMinor(preset.amount, trip.currency)) : "");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  function parseAmount(): number | null {
    try {
      const minor = toMinor(amount, trip.currency);
      return minor > 0 ? minor : null;
    } catch {
      return null;
    }
  }

  async function save() {
    const minor = parseAmount();
    const e: Errors = {};
    if (minor == null) e.amount = "Enter an amount greater than zero.";
    if (from === to) e.to = "Pick someone other than the payer.";
    setErrors(e);
    if (minor == null || e.to) return;
    setBusy(true);
    try {
      await mutate("/payments", "POST", { fromId: from, toId: to, amount: minor, note });
      toast("success", `Payment of ${money(minor)} recorded`);
      onClose();
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not record the payment");
      setBusy(false);
    }
  }

  const options = members.map((m) => (
    <option key={m.id} value={m.id}>
      {m.name}
    </option>
  ));

  return (
    <Sheet
      open
      onClose={onClose}
      title="Record a payment"
      footer={
        <Button size="lg" className="w-full" onClick={save} loading={busy}>
          Save payment
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <Field label="From">
            {(p) => (
              <Select {...p} value={from} onChange={(e) => setFrom(e.target.value)}>
                {options}
              </Select>
            )}
          </Field>
          <Field label="To" error={errors.to}>
            {(p) => (
              <Select {...p} value={to} onChange={(e) => setTo(e.target.value)}>
                {options}
              </Select>
            )}
          </Field>
        </div>
        <Field label={`Amount (${trip.currency})`} error={errors.amount}>
          {(p) => (
            <Input {...p} inputMode="decimal" className="money" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          )}
        </Field>
        <Field label="Note" hint="Optional, for example UPI or cash.">
          {(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />}
        </Field>
      </div>
    </Sheet>
  );
}
