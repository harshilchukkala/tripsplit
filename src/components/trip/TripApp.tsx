"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { useTrip } from "@/lib/client/useTrip";
import { TripCtx, makeMoney, type ExpensePreset, type TripCtxValue } from "./ctx";
import { Overview } from "./Overview";
import { RouteTab } from "./RouteTab";
import { ExpensesTab } from "./ExpensesTab";
import { BalancesTab } from "./BalancesTab";
import { PeopleTab } from "./PeopleTab";
import { SummaryTab } from "./SummaryTab";
import { ExpenseSheet } from "./ExpenseSheet";
import { InviteSheet } from "./InviteSheet";
import { TripHeader } from "./shell/TripHeader";
import { BottomTabs, TopTabs } from "./shell/TabNav";
import { TripError, TripLoading } from "./shell/TripStates";
import { useActiveTab } from "./shell/tabs";

/** The trip screen: loads and syncs the trip, provides TripCtx, and renders the shell around the open tab. */
export function TripApp({ tripId }: { tripId: string }) {
  const { state, error, syncing, connected, mutate, switchIdentity } = useTrip(tripId);
  const { tab, goTab } = useActiveTab();
  const [expenseSheet, setExpenseSheet] = useState<{ id: string | null; preset?: ExpensePreset } | null>(null);
  const [invite, setInvite] = useState(false);
  // Stable callbacks: Sheet re-runs its focus management whenever onClose changes identity.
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

  const ctx = useMemo<TripCtxValue | null>(() => {
    if (!state?.me) return null;
    const byId = new Map(state.members.map((m) => [m.id, m]));
    const order = new Map(state.members.map((m, i) => [m.id, i]));
    return {
      state,
      me: state.me,
      isAdmin: state.me.role === "admin",
      closed: state.trip.status === "closed",
      member: (id) => byId.get(id),
      memberIndex: (id) => order.get(id) ?? 0,
      money: makeMoney(state.trip.currency),
      mutate,
      openExpense: (id, preset) => setExpenseSheet({ id: id ?? null, preset }),
      goTab,
    };
  }, [state, mutate, goTab]);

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
          {ctx.closed && tab !== "summary" && (
            <p className="border-b border-hairline py-3 text-sm text-muted">
              This trip is closed.{" "}
              <button type="button" onClick={() => goTab("summary")} className="min-h-11 font-medium text-ink underline underline-offset-4">
                See the summary and settle-up plan
              </button>
            </p>
          )}
          {tab === "overview" && <Overview onInvite={openInvite} />}
          {tab === "route" && <RouteTab />}
          {tab === "expenses" && <ExpensesTab />}
          {tab === "balances" && <BalancesTab />}
          {tab === "people" && <PeopleTab onInvite={openInvite} />}
          {tab === "summary" && <SummaryTab />}
        </main>

        {showAdd && (
          <Button
            variant="ink"
            size="lg"
            onClick={() => ctx.openExpense(null)}
            className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-30 rounded-[var(--radius-surface)] md:bottom-8 md:right-8"
          >
            <Plus className="size-5" strokeWidth={1.5} aria-hidden /> Add expense
          </Button>
        )}

        <BottomTabs tab={tab} onSelect={goTab} />

        <ExpenseSheet open={!!expenseSheet} expenseId={expenseSheet?.id ?? null} preset={expenseSheet?.preset} onClose={closeExpense} />
        <InviteSheet open={invite} onClose={closeInvite} />
      </div>
    </TripCtx.Provider>
  );
}
