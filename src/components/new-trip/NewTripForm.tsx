"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Textarea, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { saveIdentity } from "@/lib/client/session";
import { COMMON_CURRENCIES } from "@/lib/money/currency";
import { todayIn } from "@/lib/time";
import { emptyTripForm, parseBudget, validateTripForm, type TripFormErrors, type TripFormValues } from "./tripForm";

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

type FieldChange = ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

/** Create a trip. The creator becomes its admin and lands on the invite sheet. */
export function NewTripForm() {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState<TripFormValues>(() => emptyTripForm(todayIn(deviceZone())));
  const [errors, setErrors] = useState<TripFormErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof TripFormValues) => (e: FieldChange) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateTripForm(f);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = { ...f, budget: parseBudget(f.budget, f.currency), timezone: deviceZone() };
      const r = await api<{ tripId: string; memberId: string; token: string }>("/api/trips", { body });
      saveIdentity({
        tripId: r.tripId,
        tripName: f.name.trim(),
        memberId: r.memberId,
        token: r.token,
        name: f.creatorName.trim(),
        role: "admin",
      });
      router.push(`/trip/${r.tripId}?invite=1`);
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not create the trip. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8 grid gap-6 sm:grid-cols-2">
      <Field label="Trip name" error={errors.name} className="sm:col-span-2">
        {(p) => <Input {...p} value={f.name} onChange={set("name")} placeholder="Rajasthan, December" autoFocus maxLength={80} />}
      </Field>
      <Field label="Your name" error={errors.creatorName} className="sm:col-span-2">
        {(p) => (
          <Input {...p} value={f.creatorName} onChange={set("creatorName")} placeholder="Aman" maxLength={80} autoComplete="given-name" />
        )}
      </Field>
      <Field label="Starting from" error={errors.origin}>
        {(p) => <Input {...p} value={f.origin} onChange={set("origin")} placeholder="Delhi" maxLength={80} />}
      </Field>
      <Field label="Ending at" error={errors.destination}>
        {(p) => <Input {...p} value={f.destination} onChange={set("destination")} placeholder="Udaipur" maxLength={80} />}
      </Field>
      <Field label="Start date" error={errors.startDate}>
        {(p) => <Input {...p} type="date" value={f.startDate} onChange={set("startDate")} />}
      </Field>
      <Field label="End date" error={errors.endDate}>
        {(p) => <Input {...p} type="date" value={f.endDate} min={f.startDate} onChange={set("endDate")} />}
      </Field>
      <Field label="Base currency" hint="Balances and the settle-up plan use this currency.">
        {(p) => (
          <Select {...p} value={f.currency} onChange={set("currency")}>
            {COMMON_CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Budget (optional)" error={errors.budget} hint="For the whole group.">
        {(p) => <Input {...p} inputMode="decimal" value={f.budget} onChange={set("budget")} placeholder="50,000" className="money" />}
      </Field>
      <Field label="Notes (optional)" className="sm:col-span-2">
        {(p) => (
          <Textarea {...p} value={f.description} onChange={set("description")} placeholder="Five days, mostly by train." maxLength={500} />
        )}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" variant="ink" loading={busy}>
          Create trip
        </Button>
      </div>
    </form>
  );
}
