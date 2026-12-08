"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { useTrip } from "@/lib/client/useTrip";
import { TripCtx, createTripCtx, type ExpensePreset, type TabKey, type TripCtxValue } from "./ctx";
import { Overview } from "./overview/Overview";
import { RouteTab } from "./route/RouteTab";
import { ExpensesTab } from "./expenses/ExpensesTab";
import { BalancesTab } from "./balances/BalancesTab";
import { PeopleTab } from "./people/PeopleTab";
import { SummaryTab } from "./summary/SummaryTab";
import { ExpenseSheet } from "./expenses/ExpenseSheet";
import { InviteSheet } from "./people/InviteSheet";
import { TripHeader } from "./shell/TripHeader";
import { BottomTabs, TopTabs } from "./shell/TabNav";
import { TripError, TripLoading } from "./shell/TripStates";
import { useActiveTab } from "./shell/tabs";

/** The open tab's screen. */
function TabPanel({ tab, onInvite }: { tab: TabKey; onInvite: () => void }) {
  switch (tab) {
    case "overview":
      return <Overview onInvite={onInvite} />;
    case "route":
      return <RouteTab />;
    case "expenses":
      return <ExpensesTab />;
    case "balances":
      return <BalancesTab />;
    case "people":
      return <PeopleTab onInvite={onInvite} />;
    case "summary":
      return <SummaryTab />;
  }
}

/** Shown above every tab but the summary once the admin has closed the trip. */
function ClosedNotice({ onSummary }: { onSummary: () => void }) {
  return (
    <p className="border-b border-hairline py-3 text-sm text-muted">
      This trip is closed.{" "}
      <button type="button" onClick={onSummary} className="min-h-11 font-medium text-ink underline underline-offset-4">
        See the summary and settle-up plan
      </button>
    </p>
  );
}

/** Floating "Add expense" button above the bottom tabs on phones, bottom right on desktop. */
function AddExpenseButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="ink"
      size="lg"
      onClick={onClick}
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-30 rounded-[var(--radius-surface)] md:bottom-8 md:right-8"
    >
      <Plus className="size-5" strokeWidth={1.5} aria-hidden /> Add expense
    </Button>
  );
}

/** The trip screen: loads and syncs the trip, provides TripCtx, and renders the shell around the open tab. */
export function TripApp({ tripId }: { tripId: string }) {
  const { state, error, syncing, connected, mutate, switchIdentity } = useTrip(tripId);
  const { tab, goTab } = useActiveTab();
  const [expenseSheet, setExpenseSheet] = useState<{ id: string | null; preset?: ExpensePreset } | null>(null);
  const [invite, setInvite] = useState(false);
  // Stable callbacks keep the memoised context and sheets from re-rendering needlessly.
  const openInvite = useCallback(() => setInvite(true), []);
  const closeInvite = useCallback(() => setInvite(false), []);
  const closeExpense = useCallback(() => setExpenseSheet(null), []);

  // A freshly created trip opens with the invite sheet (/trip/:id?invite=1).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).get("invite")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off read of the URL after hydration
    setInvite(true);
    window.history.replaceState(null, "", `/trip/${tripId}${window.location.hash}`);
  }, [tripId]);

  const ctx = useMemo<TripCtxValue | null>(
    () =>
      state
        ? createTripCtx(state, {
            mutate,
            openExpense: (id, preset) => setExpenseSheet({ id: id ?? null, preset }),
            goTab,
          })
        : null,
    [state, mutate, goTab],
  );

  if (error && !state) return <TripError error={error} />;
  if (!ctx) return <TripLoading />;

  const showAdd = !ctx.closed && (tab === "overview" || tab === "expenses");

  return (
    <TripCtx.Provider value={ctx}>
      <div className="min-h-dvh pb-36 md:pb-24">
        <TripHeader tripId={tripId} connected={connected} syncing={syncing} onInvite={openInvite} onSwitchIdentity={switchIdentity}>
          <TopTabs tab={tab} onSelect={goTab} />
        </TripHeader>

        <main id="main" className="mx-auto max-w-5xl px-6 pt-2">
          {ctx.closed && tab !== "summary" && <ClosedNotice onSummary={() => goTab("summary")} />}
          <TabPanel tab={tab} onInvite={openInvite} />
        </main>

        {showAdd && <AddExpenseButton onClick={() => ctx.openExpense(null)} />}

        <BottomTabs tab={tab} onSelect={goTab} />

        <ExpenseSheet open={!!expenseSheet} expenseId={expenseSheet?.id ?? null} preset={expenseSheet?.preset} onClose={closeExpense} />
        <InviteSheet open={invite} onClose={closeInvite} />
      </div>
    </TripCtx.Provider>
  );
}
