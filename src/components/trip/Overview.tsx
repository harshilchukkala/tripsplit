"use client";

import { Fragment, useMemo } from "react";
import { UserPlus } from "lucide-react";
import { Amount, Avatar, Button, Empty, Label, Rows, Section, cx } from "@/components/ui";
import { computeBalances } from "@/lib/money/balances";
import { settle } from "@/lib/money/settle";
import { fmtShortDate, timeAgo, zonedTime } from "@/lib/time";
import { MODE_META, useTripCtx } from "./ctx";
import { ExpenseDayList } from "./expense/ExpenseDayList";
import { FixedCostList } from "./expense/FixedCostList";

/** How many of the latest expenses the overview feed shows before "See all". */
const FEED_SIZE = 8;

/** Total spent, the budget line, my balance and the payments that involve me. */
function MoneyHeadline() {
  const { state, me, member, memberIndex, money, goTab } = useTripCtx();
  const { trip, members, expenses, payments } = state;
  const total = expenses.reduce((a, e) => a + e.baseAmount, 0);
  const balances = useMemo(() => computeBalances(members, expenses, payments), [members, expenses, payments]);
  const mine = balances.find((b) => b.memberId === me.id);
  const net = mine?.net ?? 0;
  const transfers = useMemo(() => settle(balances.map((b) => ({ id: b.memberId, net: b.net }))).filter((t) => t.from === me.id || t.to === me.id), [balances, me.id]);
  const pct = trip.budget ? (total / trip.budget) * 100 : 0;

  return (
    <div className="py-8">
      <Label>Spent so far</Label>
      <p className="mt-2 font-serif text-display text-ink">
        <Amount value={total} format={money} />
      </p>
      {trip.budget ? (
        <div className="mt-4 max-w-sm">
          <div className="h-1 overflow-hidden rounded-full bg-hairline" aria-hidden>
            <div className={cx("h-full", pct > 100 ? "bg-owe" : "bg-ink")} style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {pct > 100 ? <span className="money text-owe">{money(total - trip.budget)} over the {money(trip.budget)} budget</span> : <span className="money">{Math.round(pct)}% of the {money(trip.budget)} budget</span>}
          </p>
        </div>
      ) : null}

      <div className="mt-10" aria-live="polite">
        <Label>Your balance</Label>
        {net === 0 ? (
          <p className="mt-2 font-serif text-title text-ink">You&apos;re square with everyone.</p>
        ) : (
          <p className={cx("mt-2 font-serif text-headline", net < 0 ? "text-owe" : "text-owed")}>
            <span className="mr-3 text-title">{net < 0 ? "You owe" : "You are owed"}</span>
            <Amount value={Math.abs(net)} format={money} />
          </p>
        )}
        <p className="money mt-2 text-sm text-muted">
          You paid {money(mine?.paid ?? 0)} · your share {money(mine?.consumed ?? 0)}
        </p>
      </div>

      {transfers.length > 0 && (
        <div className="mt-6 max-w-xl">
          <Rows>
            {transfers.map((t) => {
              const other = t.from === me.id ? t.to : t.from;
              const name = member(other)?.name ?? "Someone";
              return (
                <li key={`${t.from}-${t.to}`} className="flex min-h-14 items-center gap-3 py-2">
                  <Avatar name={name} index={memberIndex(other)} size={28} />
                  <span className="flex-1 text-[15px] text-ink">{t.from === me.id ? `You pay ${name}` : `${name} pays you`}</span>
                  <span className={cx("money text-[15px]", t.from === me.id ? "text-owe" : "text-owed")}>{money(t.amount)}</span>
                </li>
              );
            })}
          </Rows>
          <Button variant="ghost" className="-ml-4 mt-2" onClick={() => goTab("balances")}>
            Settle up
          </Button>
        </div>
      )}
    </div>
  );
}

/** The route on one line: "Delhi, by train, Jaipur, by car, Ajmer ..." with mode icons. */
function RouteLine() {
  const { state, goTab } = useTripCtx();
  const { stops, legs } = state;
  const modeOf = (a: string, b: string) => legs.find((l) => l.fromStopId === a && l.toStopId === b)?.mode ?? "car";
  return (
    <Section
      title={`Route · ${stops.length} ${stops.length === 1 ? "stop" : "stops"}`}
      action={
        <Button variant="ghost" onClick={() => goTab("route")}>
          Edit route
        </Button>
      }
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-ink">
        {stops.map((s, i) => {
          const next = stops[i + 1];
          const mode = next ? MODE_META[modeOf(s.id, next.id)] : null;
          return (
            <Fragment key={s.id}>
              <span>{s.name}</span>
              {mode && (
                <span className="inline-flex items-center text-muted">
                  <mode.icon className="size-4" strokeWidth={1.5} aria-hidden />
                  <span className="sr-only">, by {mode.label.toLowerCase()}, to</span>
                </span>
              )}
            </Fragment>
          );
        })}
      </p>
    </Section>
  );
}

/** Members with their role and any late join or early leave, quietly. */
function PeopleList({ onInvite }: { onInvite: () => void }) {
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
          const note = m.leftAt ? `Left ${fmtShortDate(m.leftAt, trip.timezone)}` : Date.parse(m.joinedAt) > firstDayEnd ? `Joined ${fmtShortDate(m.joinedAt, trip.timezone)}` : null;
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

/** Recent changes by anyone in the group. */
function ActivityFeed() {
  const { state, me, member } = useTripCtx();
  return (
    <Section title="Activity">
      {state.activity.length === 0 ? (
        <p className="text-sm text-muted">Changes by anyone in the group show up here.</p>
      ) : (
        <ol className="space-y-3">
          {state.activity.slice(0, 10).map((a) => {
            const m = a.memberId ? member(a.memberId) : null;
            return (
              <li key={a.id} className="text-sm leading-snug">
                <span className="text-ink">{m?.id === me.id ? "You" : (m?.name ?? "Someone")}</span> <span className="text-muted">{a.message}</span>
                <span className="block text-xs text-muted">{timeAgo(a.createdAt)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

/** Trip at a glance: money first, then the route, the latest expenses, people and activity. */
export function Overview({ onInvite }: { onInvite: () => void }) {
  const { state, goTab } = useTripCtx();
  const latest = useMemo(() => [...state.expenses].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, FEED_SIZE), [state.expenses]);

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
          {latest.length === 0 ? <Empty>Nothing logged yet. Add an expense whenever someone pays for the group.</Empty> : <ExpenseDayList expenses={latest} headingLevel={3} />}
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
