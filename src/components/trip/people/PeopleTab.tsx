"use client";

import { useMemo, useState } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import { Avatar, Button, Rows, Section } from "@/components/ui";
import { computeBalances } from "@/lib/money/balances";
import { fmtShortDate } from "@/lib/time";
import type { Member } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { MemberDetailSheet } from "./MemberDetailSheet";
import { NetWords } from "../balances/BalanceRow";
import { CostRules } from "./CostRules";
import { MemberSheet } from "./MemberSheet";

/** Quiet status words for a member: role, device, left. */
function statusLine(m: Member, timeZone: string): string {
  const parts = [
    m.role === "admin" ? "Trip Admin" : null,
    `Joined ${fmtShortDate(m.joinedAt, timeZone)}`,
    m.leftAt ? `Left ${fmtShortDate(m.leftAt, timeZone)}` : null,
    m.claimed ? null : "Not joined on a device yet",
  ];
  return parts.filter(Boolean).join(" · ");
}

/** People tab: everyone on the trip; tapping a person opens their detail sheet. */
export function PeopleTab({ onInvite }: { onInvite: () => void }) {
  const { state, me, isAdmin, closed, memberIndex } = useTripCtx();
  const { trip, members, expenses, payments } = state;
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const balances = useMemo(
    () => new Map(computeBalances(members, expenses, payments).map((b) => [b.memberId, b])),
    [members, expenses, payments],
  );

  return (
    <div className="max-w-xl">
      <Section
        title={`${members.length} people`}
        action={
          <div className="flex gap-2">
            {isAdmin && !closed && (
              <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                <UserPlus className="size-4" strokeWidth={1.5} aria-hidden /> Add person
              </Button>
            )}
            <Button size="sm" onClick={onInvite}>
              Invite
            </Button>
          </div>
        }
      >
        <Rows>
          {members.map((m) => {
            const net = balances.get(m.id)?.net ?? 0;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setSelected(m.id)}
                  className="flex min-h-16 w-full items-center gap-3 py-3 text-left hover:bg-surface"
                >
                  <Avatar name={m.name} index={memberIndex(m.id)} size={40} faded={!!m.leftAt} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink">
                      {m.name}
                      {m.id === me.id && <span className="font-normal text-muted"> (you)</span>}
                    </span>
                    <span className="block text-xs text-muted">{statusLine(m, trip.timezone)}</span>
                  </span>
                  <NetWords net={net} className="shrink-0 text-sm" />
                  <ChevronRight className="size-4 shrink-0 text-muted" strokeWidth={1.5} aria-hidden />
                </button>
              </li>
            );
          })}
        </Rows>
      </Section>

      <Section title="How joining and leaving affects costs">
        <CostRules />
      </Section>

      <MemberDetailSheet key={selected ?? "none"} memberId={selected} onClose={() => setSelected(null)} />
      {adding && <MemberSheet member={null} onClose={() => setAdding(false)} />}
    </div>
  );
}
