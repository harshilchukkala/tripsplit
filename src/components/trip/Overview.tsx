"use client";

import { useMemo } from "react";
import { ArrowRight, CalendarClock, ChevronRight, MapPin, Receipt, UserPlus, Wallet, History } from "lucide-react";
import { Avatar, Badge, Button, Card, Empty, SectionTitle, cx } from "@/components/ui";
import { computeBalances } from "@/lib/money/balances";
import { settle } from "@/lib/money/settle";
import { fmtDate, timeAgo, zonedTime } from "@/lib/time";
import { MODE_META, useTripCtx } from "./ctx";
import { ExpenseRow } from "./ExpenseRow";

export function Overview({ onInvite }: { onInvite: () => void }) {
  const { state, me, member, money, goTab, openExpense, closed } = useTripCtx();
  const { trip, members, expenses, payments, stops, legs } = state;

  const total = expenses.reduce((a, e) => a + e.baseAmount, 0);
  const balances = useMemo(() => computeBalances(members, expenses, payments), [members, expenses, payments]);
  const mine = balances.find((b) => b.memberId === me.id);
  const myTransfers = useMemo(
    () => settle(balances.map((b) => ({ id: b.memberId, net: b.net }))).filter((t) => t.from === me.id || t.to === me.id),
    [balances, me.id],
  );
  const recent = [...expenses].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const fixed = expenses.filter((e) => e.isFixed);
  const legMode = (a: string, b: string) => legs.find((l) => l.fromStopId === a && l.toStopId === b)?.mode ?? "car";
  const pct = trip.budget ? Math.min(100, (total / trip.budget) * 100) : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Group spend</p>
            <p className="mt-1 text-2xl font-bold tabular">{money(total)}</p>
            {trip.budget ? (
              <>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className={cx("h-full rounded-full", pct > 90 ? "bg-rose-500" : pct > 70 ? "bg-amber-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {Math.round(pct)}% of {money(trip.budget)} budget
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-slate-500">{expenses.length} expenses</p>
            )}
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your balance</p>
            <p className={cx("mt-1 text-2xl font-bold tabular", (mine?.net ?? 0) > 0 ? "text-emerald-700" : (mine?.net ?? 0) < 0 ? "text-rose-600" : "")}>
              {money(Math.abs(mine?.net ?? 0))}
            </p>
            <p className="mt-1 text-xs text-slate-500">{(mine?.net ?? 0) > 0 ? "you are owed" : (mine?.net ?? 0) < 0 ? "you owe the group" : "all square"}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">You consumed</p>
            <p className="mt-1 text-2xl font-bold tabular">{money(mine?.consumed ?? 0)}</p>
            <p className="mt-1 text-xs text-slate-500">paid {money(mine?.paid ?? 0)} so far</p>
          </Card>
        </div>

        {myTransfers.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Wallet className="size-5" />
              </span>
              <div className="flex-1 text-sm">
                {myTransfers.map((t, i) => (
                  <p key={i}>
                    {t.from === me.id ? (
                      <>
                        You pay <b>{member(t.to)?.name}</b> <b className="tabular">{money(t.amount)}</b>
                      </>
                    ) : (
                      <>
                        <b>{member(t.from)?.name}</b> pays you <b className="tabular">{money(t.amount)}</b>
                      </>
                    )}
                  </p>
                ))}
              </div>
              <Button size="sm" variant="ghost" onClick={() => goTab("balances")}>
                Settle <ArrowRight className="size-4" />
              </Button>
            </div>
          </Card>
        )}

        <Card className="p-4">
          <SectionTitle
            action={
              <button onClick={() => goTab("route")} className="text-sm font-medium text-brand-700">
                Edit route
              </button>
            }
          >
            Route · {stops.length} stops
          </SectionTitle>
          <div className="no-scrollbar -mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1">
            {stops.map((s, i) => {
              const next = stops[i + 1];
              const Icon = next ? MODE_META[legMode(s.id, next.id)].icon : null;
              return (
                <div key={s.id} className="flex shrink-0 items-center gap-1">
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <p className="flex items-center gap-1 text-sm font-semibold">
                      <MapPin className={cx("size-3.5", i === 0 || !next ? "text-brand-600" : "text-slate-400")} />
                      {s.name}
                    </p>
                    {s.arriveAt || s.departAt ? <p className="text-[11px] text-slate-500">{fmtDate((s.arriveAt ?? s.departAt)!, trip.timezone)}</p> : null}
                  </div>
                  {Icon && (
                    <span className="flex items-center text-slate-400" title={MODE_META[legMode(s.id, next!.id)].label}>
                      <ChevronRight className="size-3" />
                      <Icon className="size-4 text-brand-600" />
                      <ChevronRight className="size-3" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-4 pt-4">
            <SectionTitle
              action={
                expenses.length > 0 && (
                  <button onClick={() => goTab("expenses")} className="text-sm font-medium text-brand-700">
                    See all
                  </button>
                )
              }
            >
              Latest expenses
            </SectionTitle>
          </div>
          {recent.length === 0 ? (
            <Empty icon={<Receipt className="size-6" />} title="No expenses yet" action={!closed && <Button onClick={() => openExpense(null)}>Add expense</Button>}>
              Tap Add expense whenever someone pays for the group.
            </Empty>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {recent.map((e) => (
                <ExpenseRow key={e.id} e={e} showDate />
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="p-4">
          <SectionTitle
            action={
              <Button size="sm" variant="soft" onClick={onInvite}>
                <UserPlus className="size-4" /> Invite
              </Button>
            }
          >
            People
          </SectionTitle>
          <div className="space-y-2">
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-2 text-sm">
                <Avatar name={m.name} color={m.color} size={28} faded={!!m.leftAt} />
                <span className="flex-1 truncate font-medium">
                  {m.name}
                  {m.id === me.id && <span className="font-normal text-slate-400"> (you)</span>}
                </span>
                {m.role === "admin" && <Badge tone="brand">Admin</Badge>}
                {m.leftAt ? <Badge>Left {fmtDate(m.leftAt, trip.timezone)}</Badge> : Date.parse(m.joinedAt) > Date.parse(zonedTime(trip.startDate, "23:59", trip.timezone)) ? <Badge tone="amber">Joined {fmtDate(m.joinedAt, trip.timezone)}</Badge> : null}
              </div>
            ))}
          </div>
        </Card>

        {fixed.length > 0 && (
          <Card className="p-4">
            <SectionTitle>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4 text-violet-600" /> Fixed costs
              </span>
            </SectionTitle>
            <div className="space-y-1.5 text-sm">
              {fixed.map((e) => (
                <button key={e.id} onClick={() => openExpense(e.id)} className="flex w-full justify-between gap-2 text-left hover:text-brand-700">
                  <span className="truncate">{e.title}</span>
                  <span className="shrink-0 tabular font-medium">{money(e.baseAmount)}</span>
                </button>
              ))}
            </div>
          </Card>
        )}

        <Card className="p-4">
          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <History className="size-4 text-slate-500" /> Activity
            </span>
          </SectionTitle>
          {state.activity.length === 0 ? (
            <p className="text-sm text-slate-500">Changes by anyone in the group show up here.</p>
          ) : (
            <ol className="space-y-2.5">
              {state.activity.slice(0, 12).map((a) => {
                const m = a.memberId ? member(a.memberId) : null;
                return (
                  <li key={a.id} className="flex gap-2 text-sm">
                    {m ? <Avatar name={m.name} color={m.color} size={22} /> : <span className="size-[22px]" />}
                    <span className="flex-1 leading-snug">
                      <b className="font-medium">{m?.id === me.id ? "You" : m?.name ?? "Someone"}</b> <span className="text-slate-600">{a.message}</span>
                      <span className="block text-[11px] text-slate-400">{timeAgo(a.createdAt)}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
