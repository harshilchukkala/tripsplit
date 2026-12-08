"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LayoutDashboard, Route as RouteIcon, Receipt, Scale, Users, PieChart, Plus, UserPlus, Lock, ChevronDown, RefreshCw, Check } from "lucide-react";
import { Avatar, Badge, Button, Card, Empty, Skeleton, cx } from "@/components/ui";
import { useTrip } from "@/lib/client/useTrip";
import { getSession, setActive } from "@/lib/client/session";
import { dayNumber } from "@/lib/money/summary";
import { todayIn } from "@/lib/time";
import { TripCtx, makeMoney, type TabKey, type TripCtxValue } from "./ctx";
import { Overview } from "./Overview";
import { RouteTab } from "./RouteTab";
import { ExpensesTab } from "./ExpensesTab";
import { BalancesTab } from "./BalancesTab";
import { PeopleTab } from "./PeopleTab";
import { SummaryTab } from "./SummaryTab";
import { ExpenseSheet } from "./ExpenseSheet";
import { InviteSheet } from "./InviteSheet";

const TABS: { key: TabKey; label: string; icon: typeof RouteIcon }[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "route", label: "Route", icon: RouteIcon },
  { key: "expenses", label: "Expenses", icon: Receipt },
  { key: "balances", label: "Balances", icon: Scale },
  { key: "people", label: "People", icon: Users },
  { key: "summary", label: "Summary", icon: PieChart },
];

export function TripApp({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { state, error, syncing, connected, mutate, reload, switchIdentity } = useTrip(tripId);
  const [tab, setTab] = useState<TabKey>("overview");
  const [expenseSheet, setExpenseSheet] = useState<{ id: string | null; preset?: { stopId?: string; isFixed?: boolean } } | null>(null);
  const [invite, setInvite] = useState(false);
  const [switcher, setSwitcher] = useState(false);

  useEffect(() => {
    const h = window.location.hash.slice(1) as TabKey;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (TABS.some((t) => t.key === h)) setTab(h);
    if (new URLSearchParams(window.location.search).get("invite")) {
      setInvite(true);
      window.history.replaceState(null, "", `/trip/${tripId}`);
    }
  }, [tripId]);

  const goTab = useCallback((t: TabKey) => {
    setTab(t);
    window.history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const ctx = useMemo<TripCtxValue | null>(() => {
    if (!state?.me) return null;
    const byId = new Map(state.members.map((m) => [m.id, m]));
    return {
      state,
      me: state.me,
      isAdmin: state.me.role === "admin",
      closed: state.trip.status === "closed",
      member: (id) => byId.get(id),
      money: makeMoney(state.trip.currency),
      mutate,
      openExpense: (id, preset) => setExpenseSheet({ id: id ?? null, preset }),
      goTab,
    };
  }, [state, mutate, goTab]);

  if (error && !state) {
    return (
      <div className="mx-auto max-w-md px-5 py-16">
        <Card>
          <Empty icon={<Lock className="size-6" />} title={error.status === 404 ? "Trip not found" : "You're not in this trip yet"} action={<Button onClick={() => router.push("/")}>Go home</Button>}>
            {error.status === 404 ? "It may have been deleted." : `${error.message} Ask a member for the invite link.`}
          </Empty>
        </Card>
      </div>
    );
  }

  if (!ctx) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const { trip, members } = ctx.state;
  const totalDays = dayNumber(trip.endDate, trip.startDate);
  const today = todayIn(trip.timezone);
  const dayNo = dayNumber(today, trip.startDate);
  const session = getSession(tripId);
  const identities = session ? Object.entries(session.tokens) : [];
  const stale = !connected;

  return (
    <TripCtx.Provider value={ctx}>
      <div className="min-h-dvh pb-28 md:pb-10">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
            <Link href="/" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="All trips">
              <ArrowLeft className="size-5" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[17px] font-semibold tracking-tight">{trip.name}</h1>
                {ctx.closed ? <Badge tone="amber">Closed</Badge> : trip.isDemo ? <Badge tone="violet">Demo</Badge> : null}
              </div>
              <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                <span className={cx("inline-block size-1.5 rounded-full", stale ? "bg-amber-400" : "bg-emerald-500")} />
                {stale ? "Reconnecting" : "Live"} ·{" "}
                {dayNo < 1 ? `Starts in ${1 - dayNo} day${1 - dayNo > 1 ? "s" : ""}` : dayNo > totalDays ? "Trip ended" : `Day ${dayNo} of ${totalDays}`} · {members.length} people
              </p>
            </div>
            <button onClick={() => reload()} className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 sm:block" aria-label="Refresh">
              <RefreshCw className={cx("size-4", syncing && "animate-spin")} />
            </button>
            <Button size="sm" variant="soft" onClick={() => setInvite(true)} aria-label="Invite people" className="px-2.5 sm:px-3">
              <UserPlus className="size-4" /> <span className="hidden sm:inline">Invite</span>
            </Button>
            <div className="relative">
              <button onClick={() => setSwitcher((v) => !v)} className="flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1.5 hover:bg-slate-100" aria-label="Switch identity">
                <Avatar name={ctx.me.name} color={ctx.me.color} size={30} />
                <ChevronDown className="size-4 text-slate-400" />
              </button>
              {switcher && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setSwitcher(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-64 animate-in rounded-2xl border border-slate-100 bg-white p-2 shadow-pop">
                    <p className="px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{identities.length > 1 ? "View as" : "Signed in as"}</p>
                    {identities.map(([mid, v]) => {
                      const m = ctx.member(mid);
                      return (
                        <button
                          key={mid}
                          className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-slate-50"
                          onClick={() => {
                            setActive(tripId, mid);
                            setSwitcher(false);
                            switchIdentity();
                          }}
                        >
                          <Avatar name={v.name} color={m?.color ?? "#64748b"} size={26} />
                          <span className="flex-1">{m?.name ?? v.name}</span>
                          {m?.role === "admin" && <Badge tone="brand">Admin</Badge>}
                          {mid === ctx.me.id && <Check className="size-4 text-brand-600" />}
                        </button>
                      );
                    })}
                    {identities.length > 1 && <p className="px-2 pt-1 text-[11px] text-slate-400">Demo: switch people to test roles and multi-user edits.</p>}
                  </div>
                </>
              )}
            </div>
          </div>
          <nav className="mx-auto hidden max-w-5xl gap-1 px-3 md:flex" aria-label="Trip sections">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => goTab(t.key)} className={cx("relative flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium transition", tab === t.key ? "text-brand-700" : "text-slate-500 hover:text-ink")}>
                <t.icon className="size-4" /> {t.label}
                {tab === t.key && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
              </button>
            ))}
          </nav>
        </header>

        {ctx.closed && tab !== "summary" && (
          <div className="mx-auto mt-4 max-w-5xl px-4">
            <button onClick={() => goTab("summary")} className="flex w-full items-center justify-between rounded-2xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900">
              <span>
                <b>Trip closed.</b> The final analysis and settlement are ready.
              </span>
              <span className="font-semibold">View summary</span>
            </button>
          </div>
        )}

        <main className="mx-auto max-w-5xl px-4 pt-4">
          {tab === "overview" && <Overview onInvite={() => setInvite(true)} />}
          {tab === "route" && <RouteTab />}
          {tab === "expenses" && <ExpensesTab />}
          {tab === "balances" && <BalancesTab />}
          {tab === "people" && <PeopleTab onInvite={() => setInvite(true)} />}
          {tab === "summary" && <SummaryTab />}
        </main>

        {!ctx.closed && (tab === "overview" || tab === "expenses") && (
          <button
            onClick={() => ctx.openExpense(null)}
            className="fixed bottom-24 right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-brand-600 px-5 font-semibold text-white shadow-pop transition hover:bg-brand-700 active:scale-95 md:bottom-8 md:right-8"
          >
            <Plus className="size-5" /> Add expense
          </button>
        )}

        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Trip sections">
          <div className="grid grid-cols-6">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => goTab(t.key)} className={cx("flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium", tab === t.key ? "text-brand-700" : "text-slate-500")}>
                <t.icon className={cx("size-5", tab === t.key && "stroke-[2.4]")} />
                {t.label}
              </button>
            ))}
          </div>
        </nav>

        <ExpenseSheet open={!!expenseSheet} expenseId={expenseSheet?.id ?? null} preset={expenseSheet?.preset} onClose={() => setExpenseSheet(null)} />
        <InviteSheet open={invite} onClose={() => setInvite(false)} />
      </div>
    </TripCtx.Provider>
  );
}
