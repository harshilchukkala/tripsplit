"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { Avatar, IconButton, Rows, Section, Skeleton, cx } from "@/components/ui";
import type { TripSummaryItem, TripSummaryOk } from "@/lib/client/api";
import { formatMoney } from "@/lib/money/currency";
import { fmtDay, todayIn } from "@/lib/time";
import { NET_TEXT, describeNet } from "@/components/trip/meta";
import type { SavedTrip } from "./useSavedTrips";

const isOk = (s: TripSummaryItem | undefined): s is TripSummaryOk => !!s && !("error" in s);

/** Split saved trips into active and past (closed, ended before today, or no longer reachable). */
export function groupTrips(saved: SavedTrip[], summaries: Map<string, TripSummaryItem>) {
  const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata");
  const active: SavedTrip[] = [];
  const past: SavedTrip[] = [];
  for (const t of saved) {
    const s = summaries.get(t.id);
    const isPast = isOk(s) ? s.status === "closed" || s.endDate < today : !!s;
    (isPast ? past : active).push(t);
  }
  return { active, past };
}

/** First few members as overlapping initials, with the full count for screen readers. */
function AvatarStack({ names }: { names: string[] }) {
  const shown = names.slice(0, 4);
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {shown.map((n, i) => (
          <Avatar key={i} name={n} index={i} size={24} />
        ))}
      </span>
      {names.length > shown.length && <span className="ml-1 text-xs text-muted tabular">+{names.length - shown.length}</span>}
      <span className="sr-only">{names.length === 1 ? "1 person" : `${names.length} people`}</span>
    </span>
  );
}

function TripRow({ trip, summary, onForget }: { trip: SavedTrip; summary: TripSummaryItem | undefined; onForget: (id: string) => void }) {
  const name = isOk(summary) ? summary.name : trip.session.tripName;
  const net = isOk(summary) ? describeNet(summary.myNet, (m) => formatMoney(m, summary.currency)) : null;
  return (
    <li className="flex items-center gap-2">
      <Link href={`/trip/${trip.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-4 py-4">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-serif text-title text-ink">{name}</span>
          <span className="mt-1 block truncate text-sm text-muted">
            {isOk(summary)
              ? `${fmtDay(summary.startDate)} – ${fmtDay(summary.endDate)}`
              : summary
                ? "Could not load this trip on this device"
                : `As ${trip.session.tokens[trip.session.active]?.name ?? "a member"}`}
          </span>
        </span>
        {isOk(summary) && net && (
          <span className="flex shrink-0 flex-col items-end gap-2">
            <span className={cx("money text-sm font-medium", NET_TEXT[net.tone])}>{net.text}</span>
            <AvatarStack names={summary.members.map((m) => m.name)} />
          </span>
        )}
      </Link>
      <IconButton label={`Remove ${name} from this device`} onClick={() => onForget(trip.id)} className="shrink-0">
        <X className="size-4" strokeWidth={1.5} aria-hidden />
      </IconButton>
    </li>
  );
}

/** Placeholder rows while summaries load. */
export function TripListSkeleton({ count }: { count: number }) {
  return (
    <Section title="Your trips">
      <Rows as="div">
        {Array.from({ length: Math.max(1, Math.min(count, 5)) }, (_, i) => (
          <div key={i} className="flex items-center gap-4 py-4">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
            </div>
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </Rows>
      <p className="sr-only" role="status">
        Loading your trips
      </p>
    </Section>
  );
}

/** One titled group of trip rows ("Active" or "Past"). Renders nothing when empty. */
export function TripList({
  title,
  trips,
  summaries,
  onForget,
}: {
  title: string;
  trips: SavedTrip[];
  summaries: Map<string, TripSummaryItem>;
  onForget: (id: string) => void;
}) {
  if (!trips.length) return null;
  return (
    <Section title={title}>
      <Rows>
        {trips.map((t) => (
          <TripRow key={t.id} trip={t} summary={summaries.get(t.id)} onForget={onForget} />
        ))}
      </Rows>
    </Section>
  );
}
