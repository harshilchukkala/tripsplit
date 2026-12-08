"use client";

import { useMemo } from "react";
import { Button, Empty, Section } from "@/components/ui";
import { dayNumber, summarize } from "@/lib/money/summary";
import { useTripCtx } from "./ctx";
import { shareText } from "./balances/share";
import { CategoryChart } from "./summary/CategoryChart";
import { DailyChart } from "./summary/DailyChart";
import { KeyFigures } from "./summary/KeyFigures";
import { PaidConsumedChart } from "./summary/PaidConsumedChart";
import { SettlementPlan } from "./summary/SettlementPlan";
import { SummaryHeader } from "./summary/SummaryHeader";
import { TripSettings } from "./summary/TripSettings";

/** Summary tab: live or final figures, charts, settlement plan and (for admins) trip settings. */
export function SummaryTab() {
  const { state, isAdmin, closed, member, money, openExpense } = useTripCtx();
  const { trip, members, expenses, payments } = state;
  const summary = useMemo(() => summarize(members, expenses, payments, trip.startDate, trip.timezone), [members, expenses, payments, trip.startDate, trip.timezone]);
  const days = dayNumber(trip.endDate, trip.startDate);

  function share() {
    const lines = [
      `${trip.name}: trip summary`,
      `Total ${money(summary.total)} over ${days} days`,
      ...summary.perPerson.map((p) => `${member(p.memberId)?.name}: paid ${money(p.paid)}, share ${money(p.consumed)}`),
      "",
      "Settle up:",
      ...(summary.settlement.length ? summary.settlement.map((t) => `${member(t.from)?.name} pays ${member(t.to)?.name} ${money(t.amount)}`) : ["Everyone is square"]),
    ];
    shareText(lines.join("\n"));
  }

  return (
    <div>
      <SummaryHeader onShare={share} />
      <KeyFigures summary={summary} people={members.length} days={days} />

      {summary.total === 0 ? (
        <Empty action={closed ? undefined : <Button onClick={() => openExpense(null)}>Add an expense</Button>}>Nothing logged yet. Charts appear once expenses are added.</Empty>
      ) : (
        <>
          <div className="grid gap-x-10 lg:grid-cols-2">
            <Section title="Spending by category">
              <CategoryChart summary={summary} />
            </Section>
            <Section title="Day-wise spending">
              <DailyChart summary={summary} days={days} />
            </Section>
          </div>
          <Section title="Who paid vs who consumed">
            <PaidConsumedChart summary={summary} />
          </Section>
        </>
      )}

      <div className="grid gap-x-10 lg:grid-cols-2">
        <SettlementPlan transfers={summary.settlement} />
        {isAdmin && <TripSettings />}
      </div>
    </div>
  );
}
