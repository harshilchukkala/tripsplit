"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, HandCoins, Share2, Trash2, PartyPopper } from "lucide-react";
import { Avatar, Button, Card, Empty, Field, Input, SectionTitle, Select, Sheet, cx, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { computeBalances } from "@/lib/money/balances";
import { settle, type Transfer } from "@/lib/money/settle";
import { fromMinor, toMinor } from "@/lib/money/currency";
import { dayNumber } from "@/lib/money/summary";
import { addDays, fmtDate, fmtDateTime, todayIn, zonedTime } from "@/lib/time";
import { useTripCtx } from "./ctx";

export function BalancesTab() {
  const { state, me, isAdmin, member, money, mutate } = useTripCtx();
  const toast = useToast();
  const { trip, members, expenses, payments } = state;
  const days = dayNumber(trip.endDate, trip.startDate);
  const todayNo = Math.min(days, Math.max(1, dayNumber(todayIn(trip.timezone), trip.startDate)));
  const [asOfDay, setAsOfDay] = useState<number | "now">("now");
  const [payOpen, setPayOpen] = useState<Partial<Transfer> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const asOf = asOfDay === "now" ? undefined : zonedTime(addDays(trip.startDate, asOfDay - 1), "23:59", trip.timezone);
  const balances = useMemo(() => computeBalances(members, expenses, payments, asOf), [members, expenses, payments, asOf]);
  const transfers = useMemo(() => settle(balances.map((b) => ({ id: b.memberId, net: b.net }))), [balances]);
  const maxAbs = Math.max(1, ...balances.map((b) => Math.abs(b.net)));
  const allSquare = expenses.length > 0 && transfers.length === 0;

  async function record(t: Transfer) {
    const key = `${t.from}-${t.to}`;
    setBusy(key);
    try {
      await mutate("/payments", "POST", { fromId: t.from, toId: t.to, amount: t.amount, note: "Settle up" });
      toast("success", `Recorded: ${member(t.from)?.name} paid ${member(t.to)?.name} ${money(t.amount)}`);
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not record the payment");
    } finally {
      setBusy(null);
    }
  }

  function shareText() {
    const lines = [`${trip.name}: settle up`, ...transfers.map((t) => `${member(t.from)?.name} pays ${member(t.to)?.name} ${money(t.amount)}`), "", `via TripSplit ${location.origin}`];
    const text = lines.join("\n");
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  const canRecord = (t: Transfer) => isAdmin || t.from === me.id || t.to === me.id;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card className="p-4">
          <SectionTitle>Running balances</SectionTitle>
          <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1">
            <button onClick={() => setAsOfDay("now")} className={cx("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", asOfDay === "now" ? "bg-ink text-white" : "bg-slate-100 text-slate-600")}>
              Now
            </button>
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
              <button
                key={d}
                onClick={() => setAsOfDay(d)}
                className={cx("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", asOfDay === d ? "bg-ink text-white" : "bg-slate-100 text-slate-600", d > todayNo && "opacity-50")}
              >
                End of Day {d}
              </button>
            ))}
          </div>
          <p className="mb-3 text-xs text-slate-500">
            {asOfDay === "now" ? "Including every expense and payment so far." : `As it stood at the end of Day ${asOfDay} (${fmtDate(addDays(trip.startDate, asOfDay - 1) + "T12:00:00Z", "UTC")}).`} Green is owed money, red owes.
          </p>
          <div className="space-y-3">
            {members.map((m) => {
              const b = balances.find((x) => x.memberId === m.id)!;
              const w = (Math.abs(b.net) / maxAbs) * 50;
              return (
                <div key={m.id}>
                  <div className="flex items-center gap-2">
                    <Avatar name={m.name} color={m.color} size={28} faded={!!m.leftAt} />
                    <span className="flex-1 truncate text-sm font-medium">
                      {m.name}
                      {m.id === me.id && <span className="font-normal text-slate-400"> (you)</span>}
                    </span>
                    <span className={cx("text-sm font-semibold tabular", b.net > 0 ? "text-emerald-700" : b.net < 0 ? "text-rose-600" : "text-slate-500")}>
                      {b.net === 0 ? "settled" : `${b.net > 0 ? "gets back" : "owes"} ${money(Math.abs(b.net))}`}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-2 rounded-full bg-slate-100" aria-hidden>
                    <span className="absolute left-1/2 top-[-3px] h-[14px] w-px bg-slate-300" />
                    <span
                      className={cx("absolute top-0 h-2 rounded-full", b.net >= 0 ? "bg-emerald-500" : "bg-rose-500")}
                      style={b.net >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 tabular">
                    paid {money(b.paid)} · share {money(b.consumed)}
                    {b.sent || b.received ? ` · settled ${b.sent ? `+${money(b.sent)}` : ""}${b.received ? ` -${money(b.received)}` : ""}` : ""}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="p-4">
          <SectionTitle
            action={
              transfers.length > 0 && (
                <Button size="sm" variant="ghost" onClick={shareText}>
                  <Share2 className="size-4" /> Share
                </Button>
              )
            }
          >
            {asOfDay === "now" ? "Settle up" : `Settlement at end of Day ${asOfDay}`}
          </SectionTitle>
          {expenses.length === 0 ? (
            <Empty icon={<HandCoins className="size-6" />} title="Nothing to settle yet">
              Once expenses are added, the fewest payments needed to square up appear here.
            </Empty>
          ) : allSquare ? (
            <Empty icon={<PartyPopper className="size-6" />} title="Everyone is square">
              No payments needed.
            </Empty>
          ) : (
            <>
              <p className="mb-3 text-xs text-slate-500">
                {transfers.length} payment{transfers.length > 1 ? "s" : ""} settle everything, the minimum possible for these balances.
              </p>
              <div className="space-y-2">
                {transfers.map((t) => {
                  const from = member(t.from)!;
                  const to = member(t.to)!;
                  return (
                    <div key={`${t.from}-${t.to}`} className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={from.name} color={from.color} size={26} />
                        <ArrowRight className="size-4 text-slate-400" />
                        <Avatar name={to.name} color={to.color} size={26} />
                        <span className="flex-1 truncate text-sm">
                          <b>{from.id === me.id ? "You" : from.name}</b> pay{from.id === me.id ? "" : "s"} <b>{to.id === me.id ? "you" : to.name}</b>
                        </span>
                        <span className="font-semibold tabular">{money(t.amount)}</span>
                      </div>
                      {asOfDay === "now" && canRecord(t) && (
                        <div className="mt-2 flex justify-end gap-2">
                          <Button size="sm" variant="ghost" onClick={() => setPayOpen(t)}>
                            Partial
                          </Button>
                          <Button size="sm" variant="soft" loading={busy === `${t.from}-${t.to}`} onClick={() => record(t)}>
                            <Check className="size-4" /> Mark as paid
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setPayOpen({ from: me.id })}>
            <HandCoins className="size-4" /> Record a payment
          </Button>
        </Card>

        {payments.length > 0 && (
          <Card className="p-4">
            <SectionTitle>Payments recorded</SectionTitle>
            <div className="space-y-2">
              {[...payments].reverse().map((p) => (
                <div key={p.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1">
                    <b>{member(p.fromId)?.name}</b> paid <b>{member(p.toId)?.name}</b>
                    <span className="block text-[11px] text-slate-500">{fmtDateTime(p.paidAt, trip.timezone)}{p.note ? ` · ${p.note}` : ""}</span>
                  </span>
                  <span className="font-semibold tabular">{money(p.amount)}</span>
                  {(isAdmin || p.fromId === me.id || p.toId === me.id) && (
                    <button
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                      aria-label="Remove payment"
                      onClick={async () => {
                        if (!confirm("Remove this recorded payment?")) return;
                        try {
                          await mutate(`/payments/${p.id}`, "DELETE");
                        } catch (e) {
                          toast("error", e instanceof ApiError ? e.message : "Could not remove");
                        }
                      }}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
      {payOpen && <PaymentSheet preset={payOpen} onClose={() => setPayOpen(null)} />}
    </div>
  );
}

function PaymentSheet({ preset, onClose }: { preset: Partial<Transfer>; onClose: () => void }) {
  const { state, mutate, money } = useTripCtx();
  const toast = useToast();
  const [from, setFrom] = useState(preset.from ?? state.members[0].id);
  const [to, setTo] = useState(preset.to ?? state.members.find((m) => m.id !== from)?.id ?? "");
  const [amount, setAmount] = useState(preset.amount ? String(fromMinor(preset.amount, state.trip.currency)) : "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    let minor = 0;
    try {
      minor = toMinor(amount, state.trip.currency);
    } catch {
      return toast("error", "Enter a valid amount");
    }
    if (minor <= 0) return toast("error", "Enter an amount greater than zero");
    if (from === to) return toast("error", "Pick two different people");
    setBusy(true);
    try {
      await mutate("/payments", "POST", { fromId: from, toId: to, amount: minor, note });
      toast("success", `Payment of ${money(minor)} recorded`);
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not record");
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Record a payment" footer={<Button size="lg" className="w-full" onClick={save} loading={busy}>Save payment</Button>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Select value={from} onChange={(e) => setFrom(e.target.value)}>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="To">
            <Select value={to} onChange={(e) => setTo(e.target.value)}>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={`Amount (${state.trip.currency})`}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="UPI, cash..." maxLength={200} />
        </Field>
      </div>
    </Sheet>
  );
}
