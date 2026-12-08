"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button, Field, Input, Select, Textarea, ThemeToggle, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { saveIdentity } from "@/lib/client/session";
import { COMMON_CURRENCIES, toMinor } from "@/lib/money/currency";
import { addDays, todayIn } from "@/lib/time";

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

type Form = {
  name: string;
  creatorName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  budget: string;
  description: string;
};
type Errors = Partial<Record<keyof Form, string>>;

/** Client-side checks that mirror the server schema, so mistakes show next to the field. */
function validate(f: Form): { errors: Errors; budget: number | null } {
  const errors: Errors = {};
  if (!f.name.trim()) errors.name = "Give the trip a name.";
  if (!f.creatorName.trim()) errors.creatorName = "This is how the others will see you.";
  if (!f.origin.trim()) errors.origin = "Where does the trip start?";
  if (!f.destination.trim()) errors.destination = "Where does it end?";
  if (!f.startDate) errors.startDate = "Pick a start date.";
  if (!f.endDate || f.endDate < f.startDate) errors.endDate = "The end date must be on or after the start date.";
  let budget: number | null = null;
  if (f.budget.trim()) {
    try {
      budget = toMinor(f.budget, f.currency);
    } catch {
      budget = null;
    }
    if (!budget || budget <= 0) errors.budget = "Enter an amount above zero, or leave it empty.";
  }
  return { errors, budget };
}

/** Create a trip. The creator becomes its admin and lands on the invite sheet. */
export default function NewTrip() {
  const router = useRouter();
  const toast = useToast();
  const [today] = useState(() => todayIn(deviceZone()));
  const [f, setF] = useState<Form>({
    name: "",
    creatorName: "",
    origin: "",
    destination: "",
    startDate: today,
    endDate: addDays(today, 3),
    currency: "INR",
    budget: "",
    description: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { errors: errs, budget } = validate(f);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api<{ tripId: string; memberId: string; token: string }>("/api/trips", {
        body: { ...f, budget, timezone: deviceZone() },
      });
      saveIdentity(r.tripId, f.name.trim(), r.memberId, r.token, f.creatorName.trim(), "admin");
      router.push(`/trip/${r.tripId}?invite=1`);
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not create the trip. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm text-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden /> Trips
        </Link>
        <ThemeToggle />
      </header>
      <main id="main" className="mx-auto max-w-5xl px-6 pb-16 pt-6">
        <div className="max-w-xl">
          <h1 className="font-serif text-headline text-ink">New trip</h1>
          <p className="mt-3 text-[15px] text-muted">You will be the trip admin. Stops, travel modes and invites come next.</p>
          <form onSubmit={submit} noValidate className="mt-8 grid gap-6 sm:grid-cols-2">
            <Field label="Trip name" error={errors.name} className="sm:col-span-2">
              {(p) => <Input {...p} value={f.name} onChange={set("name")} placeholder="Rajasthan, December" autoFocus maxLength={80} />}
            </Field>
            <Field label="Your name" error={errors.creatorName} className="sm:col-span-2">
              {(p) => (
                <Input
                  {...p}
                  value={f.creatorName}
                  onChange={set("creatorName")}
                  placeholder="Aman"
                  maxLength={80}
                  autoComplete="given-name"
                />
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
                <Textarea
                  {...p}
                  value={f.description}
                  onChange={set("description")}
                  placeholder="Five days, mostly by train."
                  maxLength={500}
                />
              )}
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" size="lg" variant="ink" loading={busy}>
                Create trip
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
