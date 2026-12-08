"use client";

import { useMemo } from "react";
import { Button, Empty, Section } from "@/components/ui";
import { useTripCtx } from "../ctx";
import { ExpenseDayList } from "../expenses/ExpenseDayList";
import { FixedCostList } from "../expenses/FixedCostList";
import { ActivityFeed } from "./ActivityFeed";
import { MoneyHeadline } from "./MoneyHeadline";
import { PeopleList } from "./PeopleList";
import { RouteLine } from "./RouteLine";

/** How many of the latest expenses the overview feed shows before "See all". */
const FEED_SIZE = 8;

/** Trip at a glance: money first, then the route, the latest expenses, people and activity. */
export function Overview({ onInvite }: { onInvite: () => void }) {
  const { state, goTab } = useTripCtx();
  const latest = useMemo(
    () => [...state.expenses].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, FEED_SIZE),
    [state.expenses],
  );

  return (
    <div className="grid gap-x-12 lg:grid-cols-[1fr_360px]">
      <div>
        <MoneyHeadline />
        <RouteLine />
        <Section
          title="Latest expenses"
          action={
            state.expenses.length > FEED_SIZE && (
              <Button variant="ghost" onClick={() => goTab("expenses")}>
                See all {state.expenses.length}
              </Button>
            )
          }
        >
          {latest.length === 0 ? (
            <Empty>Nothing logged yet. Add an expense whenever someone pays for the group.</Empty>
          ) : (
            <ExpenseDayList expenses={latest} headingLevel={3} />
          )}
        </Section>
      </div>
      <aside aria-label="People and activity" className="lg:pt-2">
        <PeopleList onInvite={onInvite} />
        <FixedCostList />
        <ActivityFeed />
      </aside>
    </div>
  );
}
