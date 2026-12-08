"use client";

import { Amount, Avatar, cx } from "@/components/ui";
import type { Balance } from "@/lib/money/balances";
import type { Member } from "@/lib/types";
import { useTripCtx } from "../ctx";

/** "gets back ₹3,549.99" / "owes ₹4,800" / "square", in words so colour is never the only signal. */
export function NetWords({ net, className }: { net: number; className?: string }) {
  const { money } = useTripCtx();
  if (net === 0) return <span className={cx("text-muted", className)}>square</span>;
  return (
    <span className={cx(net > 0 ? "text-owed" : "text-owe", className)}>
      {net > 0 ? "gets back " : "owes "}
      <Amount value={Math.abs(net)} format={money} />
    </span>
  );
}

/** Thin bar diverging from the centre: right for money owed to them, left for money they owe. */
function DivergingBar({ net, maxAbs }: { net: number; maxAbs: number }) {
  const width = `${(Math.abs(net) / maxAbs) * 50}%`;
  return (
    <div aria-hidden className="relative mt-2 h-2">
      <span className="absolute inset-x-0 top-1/2 h-px bg-hairline" />
      <span className="absolute left-1/2 top-0 h-2 w-px bg-hairline-strong" />
      {net !== 0 && (
        <span
          className={cx("absolute top-1/2 h-0.5 -translate-y-1/2 transition-[width] duration-200 ease-out", net > 0 ? "bg-owed" : "bg-owe")}
          style={net > 0 ? { left: "50%", width } : { right: "50%", width }}
        />
      )}
    </div>
  );
}

/** One person in the running balances list. */
export function BalanceRow({ member, balance, maxAbs }: { member: Member; balance: Balance; maxAbs: number }) {
  const { me, memberIndex, money } = useTripCtx();
  const settled = balance.sent || balance.received;
  return (
    <li className="py-4">
      <div className="flex items-center gap-3">
        <Avatar name={member.name} index={memberIndex(member.id)} faded={!!member.leftAt} />
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">
          {member.name}
          {member.id === me.id && <span className="font-normal text-muted"> (you)</span>}
        </span>
        <NetWords net={balance.net} className="text-[15px]" />
      </div>
      <div className="pl-11">
        <DivergingBar net={balance.net} maxAbs={maxAbs} />
        <p className="mt-1 text-xs text-muted tabular">
          paid {money(balance.paid)} · share {money(balance.consumed)}
          {settled
            ? ` · settled ${balance.sent ? `${money(balance.sent)} sent` : ""}${balance.sent && balance.received ? ", " : ""}${balance.received ? `${money(balance.received)} received` : ""}`
            : ""}
        </p>
      </div>
    </li>
  );
}
