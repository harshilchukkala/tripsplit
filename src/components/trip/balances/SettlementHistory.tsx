"use client";

import { Trash2 } from "lucide-react";
import { Amount, IconButton, Rows, Section, useConfirm, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { fmtShortDate } from "@/lib/time";
import type { Payment } from "@/lib/types";
import { useTripCtx } from "../ctx";

/** Recorded settle-up payments, newest first. People involved (or an admin) can remove one. */
export function SettlementHistory() {
  const { state, me, isAdmin, member, money, mutate } = useTripCtx();
  const toast = useToast();
  const confirm = useConfirm();
  const payments = [...state.payments].reverse();

  async function remove(p: Payment) {
    const ok = await confirm({
      title: "Remove this payment?",
      message: "Balances go back to how they were before it was recorded.",
      confirmLabel: "Remove payment",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await mutate(`/payments/${p.id}`, "DELETE");
      toast("success", "Payment removed");
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not remove the payment");
    }
  }

  return (
    <Section title="Settlement history">
      {payments.length === 0 ? (
        <p className="text-sm text-muted">No payments recorded yet.</p>
      ) : (
        <Rows>
          {payments.map((p) => {
            const from = member(p.fromId)?.name ?? "Someone";
            const to = member(p.toId)?.name ?? "someone";
            return (
              <li key={p.id} className="flex min-h-14 items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] text-ink">
                    {from} paid {to}
                  </p>
                  <p className="text-xs text-muted">
                    {fmtShortDate(p.paidAt, state.trip.timezone)}
                    {p.note ? ` · ${p.note}` : ""}
                  </p>
                </div>
                <Amount value={p.amount} format={money} animate={false} className="text-[15px] text-ink" />
                {(isAdmin || p.fromId === me.id || p.toId === me.id) && (
                  <IconButton label={`Remove payment from ${from} to ${to}`} onClick={() => remove(p)} className="-mr-3">
                    <Trash2 className="size-4" strokeWidth={1.5} aria-hidden />
                  </IconButton>
                )}
              </li>
            );
          })}
        </Rows>
      )}
    </Section>
  );
}
