"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Avatar, Button, Empty, Field, Input, Rows, Section, Skeleton, ThemeToggle, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { getSession, saveIdentity } from "@/lib/client/session";
import { fmtDay } from "@/lib/time";

interface Preview {
  trip: { id: string; name: string; startDate: string; endDate: string; currency: string; status: string };
  members: { id: string; name: string; claimed: boolean }[];
}

/** Invite landing page: join as a new person, or claim a name the admin already added. */
export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<Preview>(`/api/join/${encodeURIComponent(code)}`)
      .then((d) => {
        if (getSession(d.trip.id)) router.replace(`/trip/${d.trip.id}`);
        else setData(d);
      })
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : "Could not load this invite."));
  }, [code, router]);

  async function join(trip: Preview["trip"], body: { name: string } | { claimMemberId: string }, displayName: string, key: string) {
    setBusy(key);
    try {
      const r = await api<{ tripId: string; memberId: string; token: string }>(`/api/join/${encodeURIComponent(code)}`, { body });
      saveIdentity(r.tripId, trip.name, r.memberId, r.token, displayName);
      router.push(`/trip/${r.tripId}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not join. Try again.");
      setBusy(null);
    }
  }

  function submitName(e: FormEvent) {
    e.preventDefault();
    if (!data) return;
    const n = name.trim();
    if (!n) return setNameError("Enter your name so the others know who joined.");
    join(data.trip, { name: n }, n, "new");
  }

  const unclaimed = data?.members.filter((m) => !m.claimed) ?? [];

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
          {loadError ? (
            <>
              <h1 className="font-serif text-headline text-ink">Invite not found</h1>
              <Empty action={<Button onClick={() => router.push("/")}>Go to your trips</Button>}>{loadError}</Empty>
            </>
          ) : !data ? (
            <div className="space-y-4" aria-busy="true">
              <p className="sr-only" role="status">
                Loading the invite
              </p>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="mt-8 h-11 w-full" />
            </div>
          ) : (
            <>
              <p className="text-label font-medium uppercase text-muted">You are invited to</p>
              <h1 className="mt-2 font-serif text-headline text-ink">{data.trip.name}</h1>
              <p className="mt-3 text-[15px] text-muted">
                {fmtDay(data.trip.startDate)} – {fmtDay(data.trip.endDate)} · {data.members.length}{" "}
                {data.members.length === 1 ? "person" : "people"} · {data.trip.currency}
              </p>
              <div className="mt-4 flex -space-x-2" aria-hidden>
                {data.members.map((m, i) => (
                  <Avatar key={m.id} name={m.name} index={i} size={28} />
                ))}
              </div>

              {data.trip.status === "closed" ? (
                <p className="mt-8 border-t border-hairline pt-6 text-[15px] text-muted">
                  This trip has been closed by its admin, so nobody new can join.
                </p>
              ) : (
                <>
                  <form onSubmit={submitName} noValidate className="mt-8">
                    <Field
                      label="Your name"
                      error={nameError}
                      hint="Today is recorded as the day you joined, so earlier expenses are not split with you."
                    >
                      {(p) => (
                        <Input
                          {...p}
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            setNameError(null);
                          }}
                          placeholder="Neha"
                          autoFocus
                          maxLength={80}
                          autoComplete="given-name"
                        />
                      )}
                    </Field>
                    <Button type="submit" size="lg" variant="ink" className="mt-4" loading={busy === "new"}>
                      Join trip
                    </Button>
                  </form>

                  {unclaimed.length > 0 && (
                    <Section title="Already on the list?" className="mt-4">
                      <p className="mb-3 text-sm text-muted">The admin added these names. Pick yours to take it over.</p>
                      <Rows>
                        {unclaimed.map((m) => (
                          <li key={m.id}>
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => join(data.trip, { claimMemberId: m.id }, m.name, m.id)}
                              className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-surface disabled:opacity-60"
                            >
                              <Avatar name={m.name} index={data.members.indexOf(m)} size={28} />
                              <span className="flex-1 text-[15px] text-ink">I am {m.name}</span>
                              {busy === m.id && <span className="text-sm text-muted">Joining</span>}
                            </button>
                          </li>
                        ))}
                      </Rows>
                    </Section>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
