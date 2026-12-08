"use client";

import { useMemo, useState } from "react";
import { Amount, Section, Sheet, cx } from "@/components/ui";
import type { Member } from "@/lib/types";
import { computeBalances } from "@/lib/money/balances";
import { fmtShortDate, fmtTime } from "@/lib/time";
import { useTripCtx } from "../ctx";
import { NET_TEXT, netTone } from "../meta";
import { MemberActions } from "./MemberActions";
import { CategoryShares } from "./CategoryShares";
import { CostRules } from "./CostRules";
import { MemberExpenses } from "./MemberExpenses";
import { MemberSheet } from "./MemberSheet";
import { categoryShares, expensesInvolving } from "./memberStats";
import { useSetLeft } from "./useSetLeft";

function Figure({ label, value }: { label: string; value: number }) {
  const { money } = useTripCtx();
  return (
    <div className="py-3">
      <dt className="text-label font-medium uppercase text-muted">{label}</dt>
      <dd className="mt-1">
        <Amount value={value} format={money} className="text-[15px] text-ink" />
      </dd>
    </div>
  );
}

const NET_LABEL = { owed: "Gets back", owe: "Owes", square: "Square with everyone" } as const;

/** Role, join and leave times, and whether they have opened the trip on a device yet. */
function MemberFacts({ member: m, at }: { member: Member; at: (iso: string) => string }) {
  const parts = [`${m.role === "admin" ? "Trip Admin" : "Member"}`, `Joined ${at(m.joinedAt)}`];
  if (m.leftAt) parts.push(`Left ${at(m.leftAt)}`);
  if (!m.claimed) parts.push("Not joined on a device yet");
  return <p className="text-sm text-muted">{parts.join(" · ")}</p>;
}

/**
 * One person's trip at a glance: paid, consumed, net, settled, share per category, join/leave times
 * and the expenses that involve them. Admins and the person themselves can edit or mark them left.
 * Pass `memberId={null}` to close.
 */
export function MemberDetailSheet({ memberId, onClose }: { memberId: string | null; onClose: () => void }) {
  const { state, me, isAdmin, closed, member: find, money, openExpense } = useTripCtx();
  const [editing, setEditing] = useState(false);
  const setLeft = useSetLeft();
  const { members, expenses, payments, trip } = state;
  const m = memberId ? find(memberId) : undefined;
  const balance = useMemo(
    () => (memberId ? computeBalances(members, expenses, payments).find((b) => b.memberId === memberId) : undefined),
    [members, expenses, payments, memberId],
  );
  const shares = useMemo(() => (memberId ? categoryShares(expenses, memberId) : []), [expenses, memberId]);
  const involved = useMemo(() => (memberId ? expensesInvolving(expenses, memberId) : []), [expenses, memberId]);

  if (!m || !balance) return null;
  if (editing) return <MemberSheet member={m} onClose={() => setEditing(false)} />;

  const self = m.id === me.id;
  const canManage = !closed && (isAdmin || self);
  const at = (iso: string) => `${fmtShortDate(iso, trip.timezone)}, ${fmtTime(iso, trip.timezone)}`;
  const tone = netTone(balance.net);

  return (
    <Sheet
      open
      wide
      onClose={onClose}
      title={self ? `${m.name} (you)` : m.name}
      footer={
        canManage ? (
          <MemberActions member={m} self={self} isAdmin={isAdmin} onEdit={() => setEditing(true)} onSetLeft={(left) => setLeft(m, left)} />
        ) : undefined
      }
    >
      <MemberFacts member={m} at={at} />

      <div className="mt-6">
        <p className={cx("text-sm", NET_TEXT[tone])}>{NET_LABEL[tone]}</p>
        {tone !== "square" && <Amount value={Math.abs(balance.net)} format={money} className="font-serif text-headline text-ink" />}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-6 border-y border-hairline sm:grid-cols-4">
        <Figure label="Paid" value={balance.paid} />
        <Figure label="Consumed" value={balance.consumed} />
        <Figure label="Settled, sent" value={balance.sent} />
        <Figure label="Settled, received" value={balance.received} />
      </dl>

      <Section title="Share by category">
        <CategoryShares shares={shares} />
      </Section>

      <Section title={`Expenses involving ${self ? "you" : m.name}`} className="pt-0">
        <MemberExpenses
          items={involved}
          onOpen={(id) => {
            onClose();
            openExpense(id);
          }}
        />
      </Section>

      <Section title="How joining and leaving affects costs" className="pb-0 pt-0">
        <CostRules />
      </Section>
    </Sheet>
  );
}
