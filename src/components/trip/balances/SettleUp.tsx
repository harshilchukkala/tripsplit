"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { Button, Empty, Rows, Section, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import type { Transfer } from "@/lib/money/settle";
import { useTripCtx } from "../ctx";
import { TransferLine } from "./TransferLine";

/** Simplified debts with "Mark as settled" and "Partial" for the people involved (or an admin). */
export function SettleUp({
  transfers,
  title,
  live,
  onPartial,
  onShare,
}: {
  transfers: Transfer[];
  title: string;
  live: boolean;
  onPartial: (t: Partial<Transfer>) => void;
  onShare: () => void;
}) {
  const { state, me, isAdmin, member, money, mutate } = useTripCtx();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const canRecord = (t: Transfer) => live && (isAdmin || t.from === me.id || t.to === me.id);

  async function markSettled(t: Transfer) {
    setBusy(`${t.from}-${t.to}`);
    try {
      await mutate("/payments", "POST", { fromId: t.from, toId: t.to, amount: t.amount, note: "Settle up" });
      toast("success", `Recorded: ${member(t.from)?.name} paid ${member(t.to)?.name} ${money(t.amount)}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not record the payment");
    } finally {
      setBusy(null);
    }
  }

  const share =
    transfers.length > 0 ? (
      <Button size="sm" variant="ghost" onClick={onShare} className="-mr-3">
        <Share2 className="size-4" strokeWidth={1.5} aria-hidden /> Share
      </Button>
    ) : undefined;

  return (
    <Section title={title} action={share}>
      {state.expenses.length === 0 ? (
        <Empty>Nothing to settle yet. Add an expense and the fewest payments to square up appear here.</Empty>
      ) : transfers.length === 0 ? (
        <p className="py-4 text-[15px] text-muted">You&apos;re square with everyone.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted">
            {transfers.length} payment{transfers.length > 1 ? "s" : ""} settle everything, the fewest possible.
          </p>
          <Rows>
            {transfers.map((t) => (
              <li key={`${t.from}-${t.to}`} className="py-3">
                <TransferLine transfer={t} />
                {canRecord(t) && (
                  <div className="mt-2 flex gap-2 pl-10">
                    <Button size="sm" loading={busy === `${t.from}-${t.to}`} onClick={() => markSettled(t)}>
                      Mark as settled
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onPartial(t)}>
                      Partial
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </Rows>
        </>
      )}
      <Button variant="outline" className="mt-4" onClick={() => onPartial({ from: me.id })}>
        Record a payment
      </Button>
    </Section>
  );
}
