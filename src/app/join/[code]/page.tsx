"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CalendarDays, UserPlus, UserCheck } from "lucide-react";
import { Avatar, Button, Card, Field, Input, Skeleton, useToast, Empty } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { api, ApiError } from "@/lib/client/api";
import { getSession, saveIdentity } from "@/lib/client/session";

interface Preview {
  trip: { id: string; name: string; startDate: string; endDate: string; currency: string; status: string; timezone: string };
  members: { id: string; name: string; claimed: boolean; color: string }[];
}

export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<Preview>(`/api/join/${code}`)
      .then((d) => {
        if (getSession(d.trip.id)) router.replace(`/trip/${d.trip.id}`);
        else setData(d);
      })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Could not load this invite"));
  }, [code, router]);

  async function join(body: { name: string } | { claimMemberId: string }, label: string) {
    setBusy(label);
    try {
      const r = await api<{ tripId: string; memberId: string; token: string }>(`/api/join/${code}`, { body });
      const display = "name" in body ? body.name : data!.members.find((m) => m.id === body.claimMemberId)?.name ?? "";
      saveIdentity(r.tripId, data!.trip.name, r.memberId, r.token, display);
      router.push(`/trip/${r.tripId}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not join");
      setBusy(null);
    }
  }

  const unclaimed = data?.members.filter((m) => !m.claimed) ?? [];
  return (
    <div className="min-h-dvh">
      <header className="mx-auto max-w-md px-5 py-5">
        <Logo />
      </header>
      <main className="mx-auto max-w-md px-5 pb-16">
        {err ? (
          <Card>
            <Empty icon={<UserPlus className="size-6" />} title="Invite not found" action={<Button onClick={() => router.push("/")}>Go home</Button>}>
              {err}
            </Empty>
          </Card>
        ) : !data ? (
          <Card className="space-y-3 p-5">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-11 w-full" />
          </Card>
        ) : (
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">You are invited to</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{data.trip.name}</h1>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-500">
              <CalendarDays className="size-4" /> {data.trip.startDate} to {data.trip.endDate} · {data.trip.currency}
            </p>
            <div className="mt-4 flex -space-x-2">
              {data.members.map((m) => (
                <Avatar key={m.id} name={m.name} color={m.color} />
              ))}
            </div>
            {data.trip.status === "closed" ? (
              <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">This trip has been closed by the admin, so new people cannot join.</p>
            ) : (
              <>
                <form
                  className="mt-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) join({ name: name.trim() }, "new");
                  }}
                >
                  <Field label="Your name" hint="Joining now records today as your join date, so you are not charged for earlier expenses.">
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Neha" autoFocus maxLength={80} />
                  </Field>
                  <Button type="submit" size="lg" className="mt-3 w-full" loading={busy === "new"} disabled={!name.trim()}>
                    <UserPlus className="size-4" /> Join trip
                  </Button>
                </form>
                {unclaimed.length > 0 && (
                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <p className="text-sm font-medium">Already added by the admin? Tap your name:</p>
                    <div className="mt-2 grid gap-2">
                      {unclaimed.map((m) => (
                        <Button key={m.id} variant="secondary" className="justify-start" loading={busy === m.id} onClick={() => join({ claimMemberId: m.id }, m.id)}>
                          <Avatar name={m.name} color={m.color} size={24} /> I am {m.name}
                          <UserCheck className="ml-auto size-4 text-slate-400" />
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}
