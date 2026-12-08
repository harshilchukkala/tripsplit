"use client";

import { UserPlus } from "lucide-react";
import { Avatar, Button, Rows, Section } from "@/components/ui";
import { fmtShortDate, zonedTime } from "@/lib/time";
import { useTripCtx } from "../ctx";

/** Members with their role and any late join or early leave, quietly. */
export function PeopleList({ onInvite }: { onInvite: () => void }) {
  const { state, me, memberIndex } = useTripCtx();
  const { trip, members } = state;
  const firstDayEnd = Date.parse(zonedTime(trip.startDate, "23:59", trip.timezone));
  return (
    <Section
      title="People"
      action={
        <Button variant="ghost" onClick={onInvite}>
          <UserPlus className="size-4" strokeWidth={1.5} aria-hidden /> Invite
        </Button>
      }
    >
      <Rows>
        {members.map((m) => {
          const note = m.leftAt
            ? `Left ${fmtShortDate(m.leftAt, trip.timezone)}`
            : Date.parse(m.joinedAt) > firstDayEnd
              ? `Joined ${fmtShortDate(m.joinedAt, trip.timezone)}`
              : null;
          return (
            <li key={m.id} className="flex min-h-12 items-center gap-3 py-2">
              <Avatar name={m.name} index={memberIndex(m.id)} size={28} faded={!!m.leftAt} />
              <span className="flex-1 truncate text-[15px] text-ink">
                {m.name}
                {m.id === me.id && <span className="text-muted"> (you)</span>}
              </span>
              <span className="text-xs text-muted">{[m.role === "admin" && "Admin", note].filter(Boolean).join(" · ")}</span>
            </li>
          );
        })}
      </Rows>
    </Section>
  );
}
