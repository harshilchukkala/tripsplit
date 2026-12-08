"use client";

import { useMemo, useState } from "react";
import { Section } from "@/components/ui";
import { computeBalances } from "@/lib/money/balances";
import { settle, type Transfer } from "@/lib/money/settle";
import { dayNumber } from "@/lib/money/summary";
import { addDays, fmtDay, todayIn, zonedTime } from "@/lib/time";
import { useTripCtx } from "./ctx";
import { AsOfSelector, type AsOf } from "./balances/AsOfSelector";
import { BalanceRow } from "./balances/BalanceRow";
import { PaymentSheet } from "./balances/PaymentSheet";
import { SettlementHistory } from "./balances/SettlementHistory";
import { SettleUp } from "./balances/SettleUp";
import { shareText } from "./balances/share";

/** Balances tab: running balances (now or at the end of any day), settle up, and payment history. */
export function BalancesTab() {
  const { state, member, money } = useTripCtx();
  const { trip, members, expenses, payments } = state;
  const days = dayNumber(trip.endDate, trip.startDate);
  const today = Math.min(days, Math.max(1, dayNumber(todayIn(trip.timezone), trip.startDate)));
  const [asOfDay, setAsOfDay] = useState<AsOf>("now");
  const [payment, setPayment] = useState<Partial<Transfer> | null>(null);

  const asOf = asOfDay === "now" ? undefined : zonedTime(addDays(trip.startDate, asOfDay - 1), "23:59", trip.timezone);
  const balances = useMemo(() => computeBalances(members, expenses, payments, asOf), [members, expenses, payments, asOf]);
  const transfers = useMemo(() => settle(balances.map((b) => ({ id: b.memberId, net: b.net }))), [balances]);
  const byMember = new Map(balances.map((b) => [b.memberId, b]));
  const maxAbs = Math.max(1, ...balances.map((b) => Math.abs(b.net)));

  function share() {
    const lines = [`${trip.name}: settle up`, ...transfers.map((t) => `${member(t.from)?.name} pays ${member(t.to)?.name} ${money(t.amount)}`)];
    shareText(`${lines.join("\n")}\n\nvia TripSplit ${window.location.origin}`);
  }

  return (
    <div className="grid gap-x-10 lg:grid-cols-[1fr_360px]">
      <Section title="Running balances">
        <AsOfSelector value={asOfDay} onChange={setAsOfDay} days={days} startDate={trip.startDate} today={today} />
        <p aria-live="polite" className="mt-4 text-sm text-muted">
          {asOfDay === "now" ? "Including every expense and payment so far." : `As it stood at the end of Day ${asOfDay}, ${fmtDay(addDays(trip.startDate, asOfDay - 1))}.`}
        </p>
        <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
          {members.map((m) => {
            const b = byMember.get(m.id);
            return b ? <BalanceRow key={m.id} member={m} balance={b} maxAbs={maxAbs} /> : null;
          })}
        </ul>
      </Section>

      <div>
        <SettleUp
          transfers={transfers}
          title={asOfDay === "now" ? "Settle up" : `Settle up at end of Day ${asOfDay}`}
          live={asOfDay === "now"}
          onPartial={setPayment}
          onShare={share}
        />
        <SettlementHistory />
      </div>
      {payment && <PaymentSheet preset={payment} onClose={() => setPayment(null)} />}
    </div>
  );
}
