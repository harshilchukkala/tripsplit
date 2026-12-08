"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, Lock, Trash2 } from "lucide-react";
import { Avatar, Badge, Button, Field, Input, Segmented, Select, Sheet, Textarea, cx, useToast } from "@/components/ui";
import { ApiError } from "@/lib/client/api";
import { COMMON_CURRENCIES, convertMinor, formatMoney, minorDigits, toMinor } from "@/lib/money/currency";
import { inactiveReason } from "@/lib/money/eligibility";
import { computeShares } from "@/lib/money/split";
import { toZonedParts, zonedTime } from "@/lib/time";
import { CATEGORIES, type Category, type SplitType } from "@/lib/types";
import { CATEGORY_META, guessCategory, useTripCtx } from "./ctx";

const SPLIT_LABEL: Record<SplitType, string> = { equal: "Equally", exact: "Exact", shares: "Shares", percent: "%" };

export function ExpenseSheet({ open, expenseId, preset, onClose }: { open: boolean; expenseId: string | null; preset?: { stopId?: string; isFixed?: boolean }; onClose: () => void }) {
  if (!open) return null;
  return <ExpenseForm key={expenseId ?? "new"} expenseId={expenseId} preset={preset} onClose={onClose} />;
}

function ExpenseForm({ expenseId, preset, onClose }: { expenseId: string | null; preset?: { stopId?: string; isFixed?: boolean }; onClose: () => void }) {
  const { state, me, isAdmin, closed, mutate, member } = useTripCtx();
  const toast = useToast();
  const { trip, members, stops } = state;
  const existing = expenseId ? state.expenses.find((e) => e.id === expenseId) : undefined;
  const tz = trip.timezone;

  const initial = useMemo(() => {
    if (existing) {
      const p = toZonedParts(existing.occurredAt, tz);
      const digits = minorDigits(existing.currency);
      const weights: Record<string, string> = {};
      for (const s of existing.splits) weights[s.memberId] = existing.splitType === "exact" ? (s.weight / 10 ** digits).toString() : String(s.weight);
      return {
        amount: (existing.amount / 10 ** digits).toString(), currency: existing.currency, fx: String(existing.fxRate), title: existing.title, category: existing.category,
        paidBy: existing.paidBy, date: p.date, time: p.time, splitType: existing.splitType, selected: existing.splits.map((s) => s.memberId), weights,
        isFixed: existing.isFixed, stopId: existing.stopId ?? "", notes: existing.notes,
      };
    }
    const now = toZonedParts(new Date().toISOString(), tz);
    const inTrip = now.date >= trip.startDate && now.date <= trip.endDate;
    const date = inTrip || !preset?.isFixed ? now.date : trip.startDate;
    return {
      amount: "", currency: trip.currency, fx: "1", title: "", category: "food" as Category, paidBy: me.id, date, time: now.time,
      splitType: "equal" as SplitType, selected: [] as string[], weights: {} as Record<string, string>, isFixed: !!preset?.isFixed, stopId: preset?.stopId ?? "", notes: "",
    };
  }, [existing, me.id, preset, trip, tz]);

  const [f, setF] = useState(initial);
  const [catTouched, setCatTouched] = useState(!!existing);
  const [selTouched, setSelTouched] = useState(!!existing);
  const [stopTouched, setStopTouched] = useState(!!existing || !!preset?.stopId);
  const [more, setMore] = useState(!!existing?.notes || !!preset?.isFixed || !!existing?.isFixed);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [fxState, setFxState] = useState<"idle" | "loading" | "error">("idle");

  const occurredAt = useMemo(() => {
    try {
      return zonedTime(f.date, f.time || "12:00", tz);
    } catch {
      return new Date().toISOString();
    }
  }, [f.date, f.time, tz]);

  // Default participants follow the late-joiner rule until the user picks people by hand.
  const activeIds = useMemo(() => members.filter((m) => !inactiveReason(m, occurredAt)).map((m) => m.id), [members, occurredAt]);
  const selected = selTouched ? f.selected : activeIds;

  useEffect(() => {
    if (stopTouched) return;
    const t = Date.parse(occurredAt);
    const hit = stops.find((s) => s.arriveAt && s.departAt && Date.parse(s.arriveAt) <= t && t <= Date.parse(s.departAt)) ?? stops.find((s) => s.departAt && t <= Date.parse(s.departAt));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setF((x) => ({ ...x, stopId: hit?.id ?? "" }));
  }, [occurredAt, stopTouched, stops]);

  useEffect(() => {
    if (f.currency === trip.currency || existing?.currency === f.currency) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFxState("loading");
    fetch(`/api/fx?from=${f.currency}&to=${trip.currency}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (typeof d.rate === "number") {
          setF((x) => ({ ...x, fx: String(+d.rate.toFixed(6)) }));
          setFxState("idle");
        } else setFxState("error");
      })
      .catch(() => !cancelled && setFxState("error"));
    return () => {
      cancelled = true;
    };
  }, [f.currency, trip.currency, existing?.currency]);

  const amountMinor = useMemo(() => {
    try {
      const v = toMinor(f.amount, f.currency);
      return v > 0 ? v : null;
    } catch {
      return null;
    }
  }, [f.amount, f.currency]);
  const fxRate = f.currency === trip.currency ? 1 : Number(f.fx);
  const baseAmount = amountMinor && fxRate > 0 ? convertMinor(amountMinor, f.currency, trip.currency, fxRate) : null;

  const orderedSel = members.filter((m) => selected.includes(m.id));
  const weightOf = (id: string): number => {
    const raw = f.weights[id];
    if (f.splitType === "exact") {
      try {
        return raw ? toMinor(raw, f.currency) : 0;
      } catch {
        return NaN;
      }
    }
    if (f.splitType === "shares") return raw === undefined || raw === "" ? 1 : Number(raw);
    if (f.splitType === "percent") return raw === undefined || raw === "" ? 0 : Number(raw);
    return 1;
  };

  const selKey = orderedSel.map((m) => m.id).join();
  const preview = useMemo(() => {
    if (!amountMinor || !baseAmount || orderedSel.length === 0) return { shares: null as null | Map<string, number>, error: orderedSel.length === 0 ? "Pick at least one person" : null };
    try {
      const out = computeShares(f.splitType, amountMinor, baseAmount, orderedSel.map((m) => ({ memberId: m.id, weight: weightOf(m.id) })));
      return { shares: new Map(out.map((s) => [s.memberId, s.share])), error: null };
    } catch (e) {
      return { shares: null, error: (e as Error).message.replace(/\(minor units\)/, "") };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amountMinor, baseAmount, f.splitType, f.weights, selKey]);

  const exactLeft = f.splitType === "exact" && amountMinor ? amountMinor - orderedSel.reduce((a, m) => a + (weightOf(m.id) || 0), 0) : 0;
  const pctLeft = f.splitType === "percent" ? 100 - orderedSel.reduce((a, m) => a + (weightOf(m.id) || 0), 0) : 0;

  function toggle(id: string) {
    const base = selected;
    setSelTouched(true);
    setF({ ...f, selected: base.includes(id) ? base.filter((x) => x !== id) : [...base, id] });
  }

  async function save() {
    if (!f.title.trim()) return toast("error", "Add a short title, e.g. Dinner");
    if (!amountMinor) return toast("error", "Enter an amount greater than zero");
    if (!(fxRate > 0)) return toast("error", "Enter a valid exchange rate");
    if (preview.error || !preview.shares) return toast("error", preview.error ?? "Check the split");
    const outsiders = orderedSel.filter((m) => inactiveReason(m, occurredAt));
    if (outsiders.length && !isAdmin && !existing) return toast("error", `${outsiders[0].name} was not on the trip at that time. Only an admin can include them.`);
    setBusy("save");
    const body = {
      title: f.title.trim(), amount: amountMinor, currency: f.currency, fxRate, category: f.category, occurredAt, paidBy: f.paidBy, splitType: f.splitType,
      isFixed: f.isFixed, stopId: f.stopId || null, notes: f.notes, version: existing?.version,
      splits: orderedSel.map((m) => ({ memberId: m.id, weight: weightOf(m.id) })),
    };
    try {
      if (existing) await mutate(`/expenses/${existing.id}`, "PUT", body);
      else await mutate("/expenses", "POST", body);
      toast("success", existing ? "Expense updated" : `Added ${f.title.trim()}`);
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not save");
      if (e instanceof ApiError && e.status === 409) onClose();
      setBusy(null);
    }
  }

  async function remove() {
    if (!existing || !confirm(`Delete "${existing.title}"? Balances will update for everyone.`)) return;
    setBusy("delete");
    try {
      await mutate(`/expenses/${existing.id}`, "DELETE");
      toast("success", "Expense deleted");
      onClose();
    } catch (e) {
      toast("error", e instanceof ApiError ? e.message : "Could not delete");
      setBusy(null);
    }
  }

  const readOnly = closed;
  const canDelete = existing && (isAdmin || existing.createdBy === me.id || existing.paidBy === me.id);

  return (
    <Sheet
      open
      onClose={onClose}
      title={readOnly ? "Expense" : existing ? "Edit expense" : f.isFixed ? "Add fixed / planned cost" : "Add expense"}
      wide
      footer={
        readOnly ? (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Lock className="size-4" /> The trip is closed. Reopen it to edit expenses.
          </p>
        ) : (
          <div className="flex items-center gap-2">
            {canDelete && (
              <Button variant="ghost" onClick={remove} loading={busy === "delete"} className="text-rose-600">
                <Trash2 className="size-4" /> Delete
              </Button>
            )}
            <div className="ml-auto text-right text-xs text-slate-500">{baseAmount && f.currency !== trip.currency ? `= ${formatMoney(baseAmount, trip.currency)}` : null}</div>
            <Button size="lg" onClick={save} loading={busy === "save"} className="min-w-32">
              {existing ? "Save changes" : "Add expense"}
            </Button>
          </div>
        )
      }
    >
      <fieldset disabled={readOnly} className="space-y-5">
        <div className="flex items-stretch gap-2">
          <Select aria-label="Currency" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })} className="h-14 w-24 shrink-0 text-base font-semibold">
            {[...new Set([trip.currency, ...COMMON_CURRENCIES])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Input
            aria-label="Amount"
            inputMode="decimal"
            autoFocus={!existing}
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value })}
            placeholder="0"
            className="h-14 min-w-0 flex-1 text-2xl font-semibold tabular"
          />
        </div>
        {f.currency !== trip.currency && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm">
            <span>1 {f.currency} =</span>
            <Input aria-label="Exchange rate" inputMode="decimal" value={f.fx} onChange={(e) => setF({ ...f, fx: e.target.value })} className="h-9 w-28" />
            <span>{trip.currency}</span>
            <span className="text-xs text-slate-500">{fxState === "loading" ? "Fetching live rate..." : fxState === "error" ? "Live rate unavailable, enter it manually" : "Live rate, edit if your card used a different one"}</span>
          </div>
        )}

        <Input
          aria-label="Title"
          value={f.title}
          maxLength={120}
          onChange={(e) => {
            const title = e.target.value;
            const g = !catTouched ? guessCategory(title) : null;
            setF({ ...f, title, category: g ?? f.category });
          }}
          placeholder="What was it for? e.g. Dinner in Jaipur"
        />

        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          {CATEGORIES.map((c) => {
            const M = CATEGORY_META[c];
            const on = f.category === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCatTouched(true);
                  setF({ ...f, category: c });
                }}
                className={cx("flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition", on ? "border-transparent text-white" : "border-slate-200 bg-white text-slate-600")}
                style={on ? { background: M.color } : undefined}
                aria-pressed={on}
              >
                <M.icon className="size-4" /> {M.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid by">
            <Select value={f.paidBy} onChange={(e) => setF({ ...f, paidBy: e.target.value })}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === me.id ? `${m.name} (you)` : m.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Date">
              <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </Field>
            <Field label="Time">
              <Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className="w-28" />
            </Field>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Split</span>
            <Segmented value={f.splitType} onChange={(v) => setF({ ...f, splitType: v })} options={(Object.keys(SPLIT_LABEL) as SplitType[]).map((k) => ({ value: k, label: SPLIT_LABEL[k] }))} />
          </div>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {members.map((m) => {
              const on = selected.includes(m.id);
              const why = inactiveReason(m, occurredAt);
              const locked = !!why && !isAdmin && !(existing && existing.splits.some((s) => s.memberId === m.id));
              const share = preview.shares?.get(m.id);
              return (
                <div key={m.id} className={cx("flex items-center gap-3 px-3 py-2.5", locked && "opacity-60")}>
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-brand-600"
                    checked={on}
                    disabled={locked}
                    onChange={() => toggle(m.id)}
                    aria-label={`Include ${m.name}`}
                  />
                  <Avatar name={m.name} color={m.color} size={28} faded={!!why && !on} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {m.name}
                      {m.id === f.paidBy && <span className="ml-1.5 text-xs font-normal text-slate-500">paid</span>}
                    </p>
                    {why && (
                      <p className={cx("flex items-center gap-1 text-xs", on ? "text-amber-700" : "text-slate-500")}>
                        {on ? <AlertTriangle className="size-3" /> : <Lock className="size-3" />}
                        {on ? "Included by admin override" : why.replace(m.name + " ", "").replace(/^./, (c) => c.toUpperCase())}
                      </p>
                    )}
                  </div>
                  {on && f.splitType !== "equal" && (
                    <Input
                      aria-label={`${m.name} ${f.splitType}`}
                      inputMode="decimal"
                      className="h-9 w-24 text-right tabular"
                      value={f.weights[m.id] ?? ""}
                      placeholder={f.splitType === "shares" ? "1" : "0"}
                      onChange={(e) => setF({ ...f, weights: { ...f.weights, [m.id]: e.target.value } })}
                    />
                  )}
                  <span className="w-20 shrink-0 text-right text-sm font-medium tabular text-slate-700">{on && share !== undefined ? formatMoney(share, trip.currency) : on ? "-" : ""}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">
              {selTouched ? (
                <button type="button" className="font-medium text-brand-700" onClick={() => setSelTouched(false)}>
                  Reset to people present at that time
                </button>
              ) : (
                "Defaults to everyone on the trip at that date and time."
              )}
            </span>
            {f.splitType === "exact" && amountMinor ? (
              <span className={cx("font-medium", exactLeft === 0 ? "text-emerald-700" : "text-amber-700")}>
                {exactLeft === 0 ? "Adds up" : exactLeft > 0 ? `${formatMoney(exactLeft, f.currency)} left to assign` : `${formatMoney(-exactLeft, f.currency)} too much`}
              </span>
            ) : f.splitType === "percent" ? (
              <span className={cx("font-medium", Math.abs(pctLeft) < 0.005 ? "text-emerald-700" : "text-amber-700")}>{Math.abs(pctLeft) < 0.005 ? "100%" : `${+pctLeft.toFixed(2)}% left`}</span>
            ) : preview.error ? (
              <span className="font-medium text-amber-700">{preview.error}</span>
            ) : null}
          </div>
        </div>

        <button type="button" onClick={() => setMore((v) => !v)} className="flex items-center gap-1 text-sm font-medium text-slate-600">
          <ChevronDown className={cx("size-4 transition", more && "rotate-180")} /> More options
        </button>
        {more && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Stop">
              <Select
                value={f.stopId}
                onChange={(e) => {
                  setStopTouched(true);
                  setF({ ...f, stopId: e.target.value });
                }}
              >
                <option value="">No stop</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
              <input type="checkbox" className="mt-0.5 size-5 accent-brand-600" checked={f.isFixed} onChange={(e) => setF({ ...f, isFixed: e.target.checked })} />
              <span className="text-sm">
                <span className="font-medium">Fixed / planned cost</span>
                <span className="block text-xs text-slate-500">Booked in advance (hotel, cab, tickets) with a fixed list of people who must pay.</span>
              </span>
            </label>
            <Field label="Notes" className="sm:col-span-2">
              <Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={1000} placeholder="Booking reference, what was included..." />
            </Field>
          </div>
        )}
        {existing && (
          <p className="text-xs text-slate-400">
            Added by {member(existing.createdBy ?? "")?.name ?? "someone"} · {existing.isFixed && <Badge tone="violet">Fixed cost</Badge>}
          </p>
        )}
      </fieldset>
    </Sheet>
  );
}
