"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button, Field, Input, Sheet, Textarea, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { forgetTrip } from "@/lib/client/session";
import { fromMinor, toMinor } from "@/lib/money/currency";
import { useTripCtx } from "../ctx";

type Errors = Partial<Record<"name" | "endDate" | "budget", string>>;

/** Admin-only trip settings: name, dates, budget, description, and deleting the trip. */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { state, mutate } = useTripCtx();
  const router = useRouter();
  const toast = useToast();
  const t = state.trip;
  const [form, setForm] = useState({
    name: t.name,
    description: t.description,
    startDate: t.startDate,
    endDate: t.endDate,
    budget: t.budget ? String(fromMinor(t.budget, t.currency)) : "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function parseBudget(): number | null | "invalid" {
    if (!form.budget.trim()) return null;
    try {
      const minor = toMinor(form.budget, t.currency);
      return minor > 0 ? minor : "invalid";
    } catch {
      return "invalid";
    }
  }

  async function save() {
    const budget = parseBudget();
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Name is required.";
    if (form.endDate < form.startDate) e.endDate = "End date must be on or after the start date.";
    if (budget === "invalid") e.budget = "Enter the budget as a number, or leave it empty.";
    setErrors(e);
    if (Object.keys(e).length || budget === "invalid") return;
    setBusy(true);
    try {
      await mutate("", "PATCH", {
        name: form.name.trim(),
        description: form.description,
        startDate: form.startDate,
        endDate: form.endDate,
        budget,
      });
      toast("success", "Trip settings saved");
      onClose();
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not save");
      setBusy(false);
    }
  }

  async function deleteTrip() {
    if (window.prompt(`Type the trip name to delete it for everyone: ${t.name}`) !== t.name) return;
    try {
      await mutate("", "DELETE");
    } catch {
      /* the trip is gone, so the follow-up reload fails */
    }
    forgetTrip(t.id);
    router.push("/");
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Trip settings"
      footer={
        <div className="flex gap-2">
          <Button variant="danger" onClick={deleteTrip}>
            <Trash2 className="size-4" strokeWidth={1.5} aria-hidden /> Delete trip
          </Button>
          <Button className="ml-auto" onClick={save} loading={busy}>
            Save
          </Button>
        </div>
      }
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Name" error={errors.name} className="sm:col-span-2">
          {(p) => <Input {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} />}
        </Field>
        <Field label="Start date">
          {(p) => <Input {...p} type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />}
        </Field>
        <Field label="End date" error={errors.endDate}>
          {(p) => <Input {...p} type="date" value={form.endDate} min={form.startDate} onChange={(e) => set({ endDate: e.target.value })} />}
        </Field>
        <Field label={`Budget (${t.currency})`} error={errors.budget} hint="Leave empty for no budget." className="sm:col-span-2">
          {(p) => (
            <Input {...p} inputMode="decimal" className="money" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
          )}
        </Field>
        <Field label="Description" className="sm:col-span-2">
          {(p) => <Textarea {...p} value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} />}
        </Field>
      </div>
    </Sheet>
  );
}
