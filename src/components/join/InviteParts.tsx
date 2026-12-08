"use client";

import { useState, type FormEvent } from "react";
import { Avatar, Button, Field, Input, Rows, Section, Skeleton } from "@/components/ui";
import { fmtDay } from "@/lib/time";
import type { InvitePreview, JoinAs } from "./useInvite";

export function InviteLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <p className="sr-only" role="status">
        Loading the invite
      </p>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="mt-8 h-11 w-full" />
    </div>
  );
}

/** Trip name, dates, group size, currency and the faces already on it. */
export function InviteSummary({ preview: { trip, members } }: { preview: InvitePreview }) {
  return (
    <>
      <p className="text-label font-medium uppercase text-muted">You are invited to</p>
      <h1 className="mt-2 font-serif text-headline text-ink">{trip.name}</h1>
      <p className="mt-3 text-[15px] text-muted">
        {fmtDay(trip.startDate)} – {fmtDay(trip.endDate)} · {members.length} {members.length === 1 ? "person" : "people"} · {trip.currency}
      </p>
      <div className="mt-4 flex -space-x-2" aria-hidden>
        {members.map((m, i) => (
          <Avatar key={m.id} name={m.name} index={i} size={28} />
        ))}
      </div>
    </>
  );
}

/** Join as a new person. Joining records today as the join time (the late-joiner rule). */
export function JoinForm({ busy, onJoin }: { busy: boolean; onJoin: (as: JoinAs, displayName: string) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Enter your name so the others know who joined.");
    onJoin({ name: n }, n);
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8">
      <Field label="Your name" error={error} hint="Today is recorded as the day you joined, so earlier expenses are not split with you.">
        {(p) => (
          <Input
            {...p}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Neha"
            autoFocus
            maxLength={80}
            autoComplete="given-name"
          />
        )}
      </Field>
      <Button type="submit" size="lg" variant="ink" className="mt-4" loading={busy}>
        Join trip
      </Button>
    </form>
  );
}

/** Names the admin added before these people had the app; picking one takes it over. */
export function ClaimList({
  preview,
  busy,
  onJoin,
}: {
  preview: InvitePreview;
  busy: string | null;
  onJoin: (as: JoinAs, displayName: string) => void;
}) {
  const unclaimed = preview.members.filter((m) => !m.claimed);
  if (unclaimed.length === 0) return null;
  return (
    <Section title="Already on the list?" className="mt-4">
      <p className="mb-3 text-sm text-muted">The admin added these names. Pick yours to take it over.</p>
      <Rows>
        {unclaimed.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => onJoin({ claimMemberId: m.id }, m.name)}
              className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-surface disabled:opacity-60"
            >
              <Avatar name={m.name} index={preview.members.indexOf(m)} size={28} />
              <span className="flex-1 text-[15px] text-ink">I am {m.name}</span>
              {busy === m.id && <span className="text-sm text-muted">Joining</span>}
            </button>
          </li>
        ))}
      </Rows>
    </Section>
  );
}
