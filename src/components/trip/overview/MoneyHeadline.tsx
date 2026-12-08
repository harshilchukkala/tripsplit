"use client";

import { useMemo } from "react";
import { Amount, Avatar, Button, Label, Rows, cx } from "@/components/ui";
import { computeBalances } from "@/lib/money/balances";
import { settle } from "@/lib/money/settle";
import { useTripCtx } from "../ctx";
import { NET_TEXT, netTone } from "../meta";

/** Progress against the group budget: a thin bar and "62% of the ₹80,000 budget" or how much it is over by. */
function BudgetLine({ total, budget }: { total: number; budget: number }) {
  const { money } = useTripCtx();
  const pct = (total / budget) * 100;
  const over = pct > 100;
  return (
    <div className="mt-4 max-w-sm">
      <div className="h-1 overflow-hidden rounded-full bg-hairline" aria-hidden>
        <div className={cx("h-full", over ? "bg-owe" : "bg-ink")} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted">
        <span className={cx("money", over && "text-owe")}>
          {over ? `${money(total - budget)} over the ${money(budget)} budget` : `${Math.round(pct)}% of the ${money(budget)} budget`}
        </span>
      </p>
    </div>
  );
}

/** My net balance in words and figures, plus what I paid and consumed. */
function MyBalance({ net, paid, consumed }: { net: number; paid: number; consumed: number }) {
  const { money } = useTripCtx();
  const tone = netTone(net);
  return (
    <div className="mt-10" aria-live="polite">
      <Label>Your balance</Label>
      {tone === "square" ? (
        <p className="mt-2 font-serif text-title text-ink">You&apos;re square with everyone.</p>
      ) : (
        <p className={cx("mt-2 font-serif text-headline", NET_TEXT[tone])}>
          <span className="mr-3 text-title">{tone === "owe" ? "You owe" : "You are owed"}</span>
          <Amount value={Math.abs(net)} format={money} />
        </p>
      )}
      <p className="money mt-2 text-sm text-muted">
        You paid {money(paid)} · your share {money(consumed)}
      </p>
    </div>
  );
}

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

  return (
    <div className="py-8">
      <Label>Spent so far</Label>
      <p className="mt-2 font-serif text-display text-ink">
        <Amount value={total} format={money} />
      </p>
      {trip.budget ? <BudgetLine total={total} budget={trip.budget} /> : null}
      <MyBalance net={net} paid={mine?.paid ?? 0} consumed={mine?.consumed ?? 0} />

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
