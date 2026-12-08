"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Lock, LockOpen, Settings, Share2, Trophy, CalendarDays, Users, Wallet, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar, Badge, Button, Card, Field, Input, SectionTitle, Sheet, Textarea, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { forgetTrip } from "@/lib/client/session";
import { fromMinor, toMinor } from "@/lib/money/currency";
import { dayNumber, summarize } from "@/lib/money/summary";
import { fmtDate, fmtDateTime } from "@/lib/time";
import { CATEGORY_META, useTripCtx } from "./ctx";

const PAID = "#257de0";
const CONSUMED = "#f47230";

function ChartTip({ active, payload, label, money }: { active?: boolean; payload?: { name: string; value: number; color?: string; payload?: { fill?: string } }[]; label?: string; money: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs shadow-pop">
      {label && <p className="mb-1 font-semibold text-ink">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-slate-600">
          <span className="size-2 rounded-full" style={{ background: p.color ?? p.payload?.fill }} />
          {p.name}: <b className="tabular text-ink">{money(p.value)}</b>
        </p>
      ))}
    </div>
  );
}

export function SummaryTab() {
  const { state, isAdmin, closed, member, money, mutate } = useTripCtx();
  const toast = useToast();
  const { trip, members, expenses, payments } = state;
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(false);
  const s = useMemo(() => summarize(members, expenses, payments, trip.startDate, trip.timezone), [members, expenses, payments, trip.startDate, trip.timezone]);
  const days = dayNumber(trip.endDate, trip.startDate);
  const moneyShort = (n: number) => money(n, { compact: true });

  async function setStatus(status: "active" | "closed") {
    const msg = status === "closed" ? "Close the trip? Expenses and the route become read-only and the final settlement is generated. You can reopen it later." : "Reopen the trip for edits?";
    if (!confirm(msg)) return;
    setBusy(true);
    try {
      await mutate("", "PATCH", { status });
      toast("success", status === "closed" ? "Trip closed. Final settlement ready." : "Trip reopened");
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not update the trip");
    } finally {
      setBusy(false);
    }
  }

  function share() {
    const lines = [
      `${trip.name} - trip summary`,
      `Total: ${money(s.total)} over ${days} days`,
      ...s.perPerson.map((p) => `${member(p.memberId)?.name}: paid ${money(p.paid)}, share ${money(p.consumed)}`),
      "",
      "Settle up:",
      ...(s.settlement.length ? s.settlement.map((t) => `${member(t.from)?.name} pays ${member(t.to)?.name} ${money(t.amount)}`) : ["Everyone is square"]),
    ];
    const text = lines.join("\n");
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  const dayData = Array.from({ length: Math.max(days, ...s.byDay.map((d) => d.dayNo)) }, (_, i) => {
    const d = s.byDay.find((x) => x.dayNo === i + 1);
    return { name: `Day ${i + 1}`, Spent: d?.amount ?? 0 };
  }).filter((d, i) => i < days || d.Spent > 0);
  const extraDays = s.byDay.filter((d) => d.dayNo < 1);
  const personData = s.perPerson.map((p) => ({ name: member(p.memberId)?.name ?? "?", Paid: p.paid, Consumed: p.consumed }));

  return (
    <div className="space-y-4">
      <Card className={closed ? "border-amber-200 bg-amber-50/50 p-4" : "p-4"}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <p className="font-semibold">{closed ? "Final trip summary" : "Live summary"}</p>
            <p className="text-sm text-slate-500">
              {closed ? `Closed ${trip.closedAt ? fmtDateTime(trip.closedAt, trip.timezone) : ""}. Use the settlement below to square up.` : "This updates as expenses come in. The Trip Admin closes the trip at the end to lock it."}
            </p>
          </div>
          <Button variant="secondary" onClick={share}>
            <Share2 className="size-4" /> Share
          </Button>
          {isAdmin &&
            (closed ? (
              <Button variant="secondary" onClick={() => setStatus("active")} loading={busy}>
                <LockOpen className="size-4" /> Reopen
              </Button>
            ) : (
              <Button onClick={() => setStatus("closed")} loading={busy}>
                <Lock className="size-4" /> Close trip
              </Button>
            ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: Wallet, label: "Total trip cost", value: money(s.total) },
          { icon: Users, label: "Average per person", value: money(members.length ? Math.round(s.total / members.length) : 0) },
          { icon: CalendarDays, label: "Average per day", value: money(Math.round(s.total / Math.max(1, days))) },
          { icon: Trophy, label: "Biggest expense", value: s.biggest ? money(s.biggest.baseAmount) : "-", sub: s.biggest?.title },
        ].map((k) => (
          <Card key={k.label} className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <k.icon className="size-3.5" /> {k.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular">{k.value}</p>
            {k.sub && <p className="truncate text-xs text-slate-500">{k.sub}</p>}
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <SectionTitle>Spending by category</SectionTitle>
          {s.total === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No expenses yet.</p>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
              <div className="mx-auto h-44 w-44">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={s.byCategory.map((c) => ({ name: CATEGORY_META[c.category].label, value: c.amount, fill: CATEGORY_META[c.category].color }))} dataKey="value" innerRadius={52} outerRadius={84} paddingAngle={1.5} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                      {s.byCategory.map((c) => (
                        <Cell key={c.category} fill={CATEGORY_META[c.category].color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTip money={money} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {s.byCategory.map((c) => {
                    const M = CATEGORY_META[c.category];
                    return (
                      <tr key={c.category} className="border-b border-slate-100 last:border-0">
                        <td className="py-1.5">
                          <span className="inline-flex items-center gap-2">
                            <span className="size-2.5 rounded-full" style={{ background: M.color }} />
                            {M.label}
                          </span>
                        </td>
                        <td className="py-1.5 text-right tabular text-slate-500">{Math.round((c.amount / s.total) * 100)}%</td>
                        <td className="py-1.5 text-right font-medium tabular">{money(c.amount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <SectionTitle>Day-wise spending</SectionTitle>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={dayData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eef0f3" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={moneyShort} width={56} />
                <Tooltip content={<ChartTip money={money} />} cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="Spent" fill="#0b8075" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {extraDays.length > 0 && <p className="mt-2 text-xs text-slate-500">Plus {money(extraDays.reduce((a, d) => a + d.amount, 0))} booked before the trip started.</p>}
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle>Who paid vs. who consumed</SectionTitle>
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={personData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barGap={2}>
              <CartesianGrid vertical={false} stroke="#eef0f3" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#334155" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={moneyShort} width={56} />
              <Tooltip content={<ChartTip money={money} />} cursor={{ fill: "#f1f5f9" }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Paid" fill={PAID} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
              <Bar dataKey="Consumed" fill={CONSUMED} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 font-semibold">Person</th>
                <th className="py-2 text-right font-semibold">Paid</th>
                <th className="py-2 text-right font-semibold">Consumed</th>
                <th className="py-2 text-right font-semibold">Settled</th>
                <th className="py-2 text-right font-semibold">Net</th>
              </tr>
            </thead>
            <tbody>
              {s.perPerson.map((p) => {
                const m = member(p.memberId);
                return (
                  <tr key={p.memberId} className="border-t border-slate-100">
                    <td className="py-2">
                      <span className="inline-flex items-center gap-2">
                        {m && <Avatar name={m.name} color={m.color} size={22} />} {m?.name}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular">{money(p.paid)}</td>
                    <td className="py-2 text-right tabular">{money(p.consumed)}</td>
                    <td className="py-2 text-right tabular text-slate-500">{p.sent || p.received ? money(p.sent - p.received, { sign: true }) : "-"}</td>
                    <td className={`py-2 text-right font-semibold tabular ${p.net > 0 ? "text-emerald-700" : p.net < 0 ? "text-rose-600" : "text-slate-500"}`}>{money(p.net, { sign: true })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle>
          Settlement plan <Badge tone="brand" className="ml-1">{s.settlement.length} payment{s.settlement.length === 1 ? "" : "s"}</Badge>
        </SectionTitle>
        {s.settlement.length === 0 ? (
          <p className="text-sm text-slate-500">{expenses.length ? "Everyone is square. Nothing to pay." : "Add expenses to see the settlement."}</p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              {s.settlement.map((t) => {
                const a = member(t.from)!;
                const b = member(t.to)!;
                return (
                  <div key={`${t.from}-${t.to}`} className="flex items-center gap-2 rounded-xl bg-slate-50 p-3">
                    <Avatar name={a.name} color={a.color} size={28} />
                    <ArrowRight className="size-4 text-slate-400" />
                    <Avatar name={b.name} color={b.color} size={28} />
                    <span className="flex-1 text-sm">
                      <b>{a.name}</b> pays <b>{b.name}</b>
                    </span>
                    <span className="font-bold tabular">{money(t.amount)}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Debts are simplified to the fewest possible payments (circular debts cancel out). Recorded payments are already deducted. Record payments in the Balances tab.
            </p>
          </>
        )}
      </Card>

      {isAdmin && (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <Settings className="size-5 text-slate-400" />
          <div className="flex-1 text-sm">
            <p className="font-semibold">Trip settings</p>
            <p className="text-slate-500">
              {fmtDate(trip.startDate + "T12:00:00Z", "UTC", { day: "numeric", month: "short", year: "numeric" })} to {fmtDate(trip.endDate + "T12:00:00Z", "UTC", { day: "numeric", month: "short", year: "numeric" })} · {trip.currency} · {trip.timezone}
            </p>
          </div>
          <Button variant="secondary" onClick={() => setSettings(true)} disabled={closed}>
            Edit settings
          </Button>
        </Card>
      )}
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}
    </div>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { state, mutate } = useTripCtx();
  const router = useRouter();
  const toast = useToast();
  const t = state.trip;
  const [f, setF] = useState({ name: t.name, description: t.description, startDate: t.startDate, endDate: t.endDate, budget: t.budget ? String(fromMinor(t.budget, t.currency)) : "" });
  const [busy, setBusy] = useState(false);

  async function save() {
    let budget: number | null = null;
    if (f.budget.trim()) {
      try {
        budget = toMinor(f.budget, t.currency);
      } catch {
        return toast("error", "Budget must be a number");
      }
    }
    setBusy(true);
    try {
      await mutate("", "PATCH", { name: f.name, description: f.description, startDate: f.startDate, endDate: f.endDate, budget: budget && budget > 0 ? budget : null });
      toast("success", "Trip settings saved");
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not save");
      setBusy(false);
    }
  }

  async function del() {
    if (prompt(`Type the trip name to delete it for everyone: ${t.name}`) !== t.name) return;
    try {
      await mutate("", "DELETE");
    } catch {
      /* the trip is gone, reload fails */
    }
    forgetTrip(t.id);
    router.push("/");
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Trip settings"
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" className="text-rose-600" onClick={del}>
            <Trash2 className="size-4" /> Delete trip
          </Button>
          <Button size="lg" className="ml-auto" onClick={save} loading={busy}>
            Save
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} />
        </Field>
        <Field label="Start date">
          <Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </Field>
        <Field label="End date">
          <Input type="date" value={f.endDate} min={f.startDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
        </Field>
        <Field label={`Budget (${t.currency})`} hint="Leave empty for no budget" className="sm:col-span-2">
          <Input inputMode="decimal" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={500} />
        </Field>
      </div>
    </Sheet>
  );
}
