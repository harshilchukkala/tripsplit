"use client";

import { Amount, Avatar } from "@/components/ui";
import type { Transfer } from "@/lib/money/settle";
import { useTripCtx } from "../ctx";

/** "Riya pays Neha ₹4,800", with "You" when it involves the viewer. */
export function TransferLine({ transfer }: { transfer: Transfer }) {
  const { me, member, memberIndex, money } = useTripCtx();
  const from = member(transfer.from);
  const to = member(transfer.to);
  const fromName = transfer.from === me.id ? "You" : (from?.name ?? "Someone");
  const toName = transfer.to === me.id ? "you" : (to?.name ?? "someone");
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Avatar name={from?.name ?? "?"} index={memberIndex(transfer.from)} size={28} />
      <p className="min-w-0 flex-1 text-[15px] text-ink">
        <span className="font-medium">{fromName}</span> {transfer.from === me.id ? "pay" : "pays"}{" "}
        <span className="font-medium">{toName}</span>
      </p>
      <Amount value={transfer.amount} format={money} className="text-[15px] font-medium text-ink" />
    </div>
  );
}
