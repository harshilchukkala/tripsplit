"use client";

import Link from "next/link";
import { ArrowLeft, UserPlus } from "lucide-react";
import { IconButton, ThemeToggle, cx } from "@/components/ui";
import type { Trip } from "@/lib/types";
import { dayNumber } from "@/lib/money/summary";
import { fmtDay, todayIn } from "@/lib/time";
import { useTripCtx } from "../ctx";
import { IdentityMenu } from "./IdentityMenu";

/** "Day 6 of 6", "Starts Fri, 12 Dec", "Ended Wed, 17 Dec" or "Closed". */
export function tripProgress(trip: Trip): string {
  if (trip.status === "closed") return "Closed";
  const total = dayNumber(trip.endDate, trip.startDate);
  const day = dayNumber(todayIn(trip.timezone), trip.startDate);
  if (day < 1) return `Starts ${fmtDay(trip.startDate)}`;
  if (day > total) return `Ended ${fmtDay(trip.endDate)}`;
  return `Day ${day} of ${total}`;
}

/** Quiet visual sync word. Screen readers get only connection changes (see the status region below). */
function SyncStatus({ connected, syncing }: { connected: boolean; syncing: boolean }) {
  return (
    <span aria-hidden className={cx("text-xs", connected ? "text-muted" : "text-warn")}>
      {!connected ? "Reconnecting" : syncing ? "Syncing" : "Synced"}
    </span>
  );
}

/** Flat trip header: back, trip name and status, invite, theme and identity. Tabs render below it. */
export function TripHeader({
  tripId,
  connected,
  syncing,
  onInvite,
  onSwitchIdentity,
  children,
}: {
  tripId: string;
  connected: boolean;
  syncing: boolean;
  onInvite: () => void;
  onSwitchIdentity: () => void;
  children?: React.ReactNode;
}) {
  const { state } = useTripCtx();
  const { trip, members } = state;
  const subtitle = [tripProgress(trip), `${members.length} ${members.length === 1 ? "person" : "people"}`, trip.isDemo && "Sample trip"]
    .filter(Boolean)
    .join(" · ");

  return (
    <header className="border-b border-hairline bg-canvas">
      <div className="mx-auto max-w-5xl px-2 sm:px-4">
        <div className="flex items-center gap-1 py-2 sm:gap-2">
          <Link
            href="/"
            aria-label="All trips"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted transition-colors duration-150 hover:bg-surface hover:text-ink"
          >
            <ArrowLeft className="size-5" strokeWidth={1.5} aria-hidden />
          </Link>
          <div className="min-w-0 flex-1 px-1">
            <h1 className="truncate font-serif text-title text-ink">{trip.name}</h1>
            <p className="flex min-w-0 items-center gap-2 text-sm text-muted">
              <span className="truncate">{subtitle}</span>
              <span aria-hidden className="shrink-0">
                ·
              </span>
              <span className="shrink-0">
                <SyncStatus connected={connected} syncing={syncing} />
              </span>
            </p>
          </div>
          <p className="sr-only" role="status">
            {connected ? "" : "Connection lost. Reconnecting."}
          </p>
          <IconButton label="Invite people" onClick={onInvite}>
            <UserPlus className="size-5" strokeWidth={1.5} aria-hidden />
          </IconButton>
          <ThemeToggle />
          <IdentityMenu tripId={tripId} onSwitch={onSwitchIdentity} />
        </div>
        {children && <div className="px-2">{children}</div>}
      </div>
    </header>
  );
}
