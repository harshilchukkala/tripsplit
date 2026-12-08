"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Route, Users, Receipt, Scale, Sparkles, MapPin, ChevronRight, Trash2 } from "lucide-react";
import { Button, Card, Input, useToast } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { api, ApiError } from "@/lib/client/api";
import { allSessions, forgetTrip, saveIdentity, type TripSession } from "@/lib/client/session";

export default function Home() {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [demoLoading, setDemoLoading] = useState(false);
  const [trips, setTrips] = useState<[string, TripSession][]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTrips(Object.entries(allSessions()).sort((a, b) => b[1].savedAt - a[1].savedAt));
  }, []);

  async function startDemo() {
    setDemoLoading(true);
    try {
      const d = await api<{ tripId: string; members: { memberId: string; name: string; token: string; role: string }[] }>("/api/demo", { method: "POST" });
      for (const m of [...d.members].reverse()) saveIdentity(d.tripId, "Rajasthan Trip", m.memberId, m.token, m.name, m.role);
      router.push(`/trip/${d.tripId}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not create the demo trip");
      setDemoLoading(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase().replace(/.*\/join\//, "");
    if (c.length < 4) return toast("error", "Enter the 6-character join code");
    router.push(`/join/${c}`);
  }

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <Link href="/new" className="text-sm font-medium text-brand-700 hover:underline">
          New trip
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16">
        <section className="grid items-center gap-10 py-6 md:grid-cols-[1.1fr_1fr] md:py-14">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              <Sparkles className="size-3.5" /> Group trips, minus the spreadsheet
            </span>
            <h1 className="mt-4 text-4xl font-bold leading-[1.1] tracking-tight text-ink md:text-5xl">
              Plan the route. <br />
              Split the bill. <span className="text-brand-600">Stay friends.</span>
            </h1>
            <p className="mt-4 max-w-lg text-lg text-slate-600">
              Multi-stop routes with travel modes, shared expenses that respect who was actually there, and a settlement with the fewest possible payments.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" onClick={() => router.push("/new")}>
                Create a trip <ArrowRight className="size-4" />
              </Button>
              <Button size="lg" variant="secondary" onClick={startDemo} loading={demoLoading}>
                Try the Rajasthan demo
              </Button>
            </div>
            <form onSubmit={join} className="mt-6 flex max-w-sm gap-2">
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Have a join code? e.g. K7Q2XM" aria-label="Join code" className="uppercase placeholder:normal-case" />
              <Button type="submit" variant="soft">
                Join
              </Button>
            </form>
          </div>

          <Card className="relative overflow-hidden p-5">
            <div className="absolute -right-16 -top-16 size-48 rounded-full bg-brand-100 blur-2xl" />
            <p className="relative text-xs font-semibold uppercase tracking-wide text-slate-500">Rajasthan Trip · Day 6</p>
            <div className="relative mt-3 flex flex-wrap items-center gap-1.5 text-sm font-medium">
              {["Delhi", "Jaipur", "Ajmer", "Pushkar", "Udaipur"].map((s, i, a) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1">
                    <MapPin className="size-3.5 text-brand-600" />
                    {s}
                  </span>
                  {i < a.length - 1 && <ChevronRight className="size-3.5 text-slate-400" />}
                </span>
              ))}
            </div>
            <div className="relative mt-5 space-y-2">
              {[
                ["Riya", "pays", "Neha", "₹4,800"],
                ["Karan", "pays", "Aman", "₹3,549.99"],
                ["Karan", "pays", "Neha", "₹250"],
              ].map(([a, v, b, amt]) => (
                <div key={a + b} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
                  <span>
                    <b>{a}</b> {v} <b>{b}</b>
                  </span>
                  <span className="font-semibold tabular">{amt}</span>
                </div>
              ))}
            </div>
            <p className="relative mt-3 text-xs text-slate-500">From the demo trip: Neha joined on Day 4, so the Jaipur hotel and Day 2 dinner are not on her. 3 payments settle 4 people.</p>
          </Card>
        </section>

        {trips.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Your trips on this device</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {trips.map(([id, s]) => (
                <Card key={id} className="flex items-center justify-between gap-3 p-4">
                  <Link href={`/trip/${id}`} className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.tripName}</p>
                    <p className="truncate text-sm text-slate-500">as {s.tokens[s.active]?.name ?? "member"}</p>
                  </Link>
                  <button
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                    aria-label={`Forget ${s.tripName} on this device`}
                    onClick={() => {
                      forgetTrip(id);
                      setTrips((t) => t.filter(([x]) => x !== id));
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </Card>
              ))}
            </div>
          </section>
        )}

        <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Route, "Multi-stop routes", "Any number of stops, insert or reorder anytime, a travel mode for every leg, map and time estimates."],
            [Users, "Join or leave mid-trip", "Late joiners are never charged for what happened before they arrived. Early leavers stop paying."],
            [Receipt, "Two-tap expenses", "Equal, exact, shares or percent. Rounding always adds up to the paisa. Any currency."],
            [Scale, "Fewest payments", "Debt simplification that finds the minimum number of transfers, circular debts cancelled."],
          ].map(([Icon, t, d]) => {
            const I = Icon as typeof Route;
            return (
              <Card key={t as string} className="p-5">
                <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <I className="size-5" />
                </div>
                <p className="font-semibold">{t as string}</p>
                <p className="mt-1 text-sm text-slate-500">{d as string}</p>
              </Card>
            );
          })}
        </section>
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">Built for GDG IIT Patna x Hack2Skill Prompt Wars · TripSplit</footer>
    </div>
  );
}
