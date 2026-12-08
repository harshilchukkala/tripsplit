"use client";

import { Section } from "@/components/ui";
import { timeAgo } from "@/lib/time";
import { useTripCtx } from "../ctx";

/** How many recent changes the feed shows. */
const ACTIVITY_SIZE = 10;

/** Recent changes by anyone in the group. */
export function ActivityFeed() {
  const { state, me, member } = useTripCtx();
  return (
    <Section title="Activity">
      {state.activity.length === 0 ? (
        <p className="text-sm text-muted">Changes by anyone in the group show up here.</p>
      ) : (
        <ol className="space-y-3">
          {state.activity.slice(0, ACTIVITY_SIZE).map((a) => {
            const m = a.memberId ? member(a.memberId) : null;
            return (
              <li key={a.id} className="text-sm leading-snug">
                <span className="text-ink">{m?.id === me.id ? "You" : (m?.name ?? "Someone")}</span>{" "}
                <span className="text-muted">{a.message}</span>
                <span className="block text-xs text-muted">{timeAgo(a.createdAt)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}
