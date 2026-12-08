"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button, Card, Field, Input, Select, Textarea, useToast } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { api, ApiError } from "@/lib/client/api";
import { saveIdentity } from "@/lib/client/session";
import { COMMON_CURRENCIES, toMinor } from "@/lib/money/currency";
import { addDays } from "@/lib/time";

export default function NewTrip() {
  const router = useRouter();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({
    name: "", creatorName: "", origin: "", destination: "", startDate: today, endDate: addDays(today, 3), currency: "INR", budget: "", description: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = "Give your trip a name";
    if (!f.creatorName.trim()) errs.creatorName = "Your name is how friends will see you";
    if (!f.origin.trim()) errs.origin = "Where does the trip start?";
    if (!f.destination.trim()) errs.destination = "Where does it end?";
    if (f.endDate < f.startDate) errs.endDate = "Ends before it starts";
    let budget: number | null = null;
    if (f.budget.trim()) {
      try {
        budget = toMinor(f.budget, f.currency);
        if (budget <= 0) throw new Error();
      } catch {
        errs.budget = "Enter a valid amount";
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const r = await api<{ tripId: string; memberId: string; token: string }>("/api/trips", { body: { ...f, budget, timezone } });
      saveIdentity(r.tripId, f.name, r.memberId, r.token, f.creatorName, "admin");
      router.push(`/trip/${r.tripId}?invite=1`);
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Could not create the trip");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 py-5">
        <Logo />
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink">
          <ArrowLeft className="size-4" /> Back
        </Link>
      </header>
      <main className="mx-auto max-w-2xl px-5 pb-16">
        <h1 className="text-2xl font-bold tracking-tight">Start a new trip</h1>
        <p className="mt-1 text-slate-500">You will be the Trip Admin. Invite friends with a link right after.</p>
        <form onSubmit={submit} noValidate>
          <Card className="mt-6 grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Trip name" error={errors.name} className="sm:col-span-2">
              <Input value={f.name} onChange={set("name")} placeholder="Rajasthan Trip" autoFocus maxLength={80} />
            </Field>
            <Field label="Your name" error={errors.creatorName} className="sm:col-span-2">
              <Input value={f.creatorName} onChange={set("creatorName")} placeholder="Aman" maxLength={80} autoComplete="given-name" />
            </Field>
            <Field label="Origin" error={errors.origin}>
              <Input value={f.origin} onChange={set("origin")} placeholder="Delhi" maxLength={80} />
            </Field>
            <Field label="Destination" error={errors.destination}>
              <Input value={f.destination} onChange={set("destination")} placeholder="Udaipur" maxLength={80} />
            </Field>
            <Field label="Start date">
              <Input type="date" value={f.startDate} onChange={set("startDate")} />
            </Field>
            <Field label="End date" error={errors.endDate}>
              <Input type="date" value={f.endDate} min={f.startDate} onChange={set("endDate")} />
            </Field>
            <Field label="Base currency" hint="All balances and the settlement use this currency.">
              <Select value={f.currency} onChange={set("currency")}>
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Budget (optional)" error={errors.budget} hint="Total for the group. Shown as a progress bar.">
              <Input inputMode="decimal" value={f.budget} onChange={set("budget")} placeholder="50000" />
            </Field>
            <Field label="Description (optional)" className="sm:col-span-2">
              <Textarea value={f.description} onChange={set("description")} placeholder="What's the plan?" maxLength={500} />
            </Field>
          </Card>
          <p className="mt-3 text-sm text-slate-500">You can add stops in between, choose travel modes and invite people on the next screen.</p>
          <Button type="submit" size="lg" className="mt-5 w-full sm:w-auto" loading={busy}>
            Create trip <ArrowRight className="size-4" />
          </Button>
        </form>
      </main>
    </div>
  );
}
