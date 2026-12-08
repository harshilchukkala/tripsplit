"use client";

import { useMemo } from "react";
import { Amount, Avatar, Button, Label, Rows, cx } from "@/components/ui";
import { computeBalances } from "@/lib/money/balances";
import { settle } from "@/lib/money/settle";
import { useTripCtx } from "../ctx";

/** Total spent, the budget line, my balance and the payments that involve me. */
export function MoneyHeadline() {
  const { state, me, member, memberIndex, money, goTab } = useTripCtx();
  const { trip, members, expenses, payments } = state;
  const total = expenses.reduce((a, e) => a + e.baseAmount, 0);
  const balances = useMemo(() => computeBalances(members, expenses, payments), [members, expenses, payments]);
  const mine = balances.find((b) => b.memberId === me.id);
  const net = mine?.net ?? 0;
  const transfers = useMemo(
    () => settle(balances.map((b) => ({ id: b.memberId, net: b.net }))).filter((t) => t.from === me.id || t.to === me.id),
    [balances, me.id],
  );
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
            {pct > 100 ? (
              <span className="money text-owe">
                {money(total - trip.budget)} over the {money(trip.budget)} budget
              </span>
            ) : (
              <span className="money">
                {Math.round(pct)}% of the {money(trip.budget)} budget
              </span>
            )}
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
