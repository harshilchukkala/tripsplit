"use client";

import { useMemo, useState } from "react";
import { Download, Receipt, Search } from "lucide-react";
import { Button, Card, Empty, Input, Select, cx } from "@/components/ui";
import { CATEGORIES, type Category } from "@/lib/types";
import { dayNumber, localDay } from "@/lib/money/summary";
import { fmtDate } from "@/lib/time";
import { fromMinor } from "@/lib/money/currency";
import { CATEGORY_META, useTripCtx } from "./ctx";
import { ExpenseRow } from "./ExpenseRow";

export function ExpensesTab() {
  const { state, me, member, money, openExpense, closed } = useTripCtx();
  const { trip } = state;
  const [cat, setCat] = useState<Category | "all" | "fixed">("all");
  const [who, setWho] = useState<string>("all");
  const [q, setQ] = useState("");

  const list = useMemo(
    () =>
      state.expenses
        .filter((e) => (cat === "all" ? true : cat === "fixed" ? e.isFixed : e.category === cat))
        .filter((e) => (who === "all" ? true : e.paidBy === who || e.splits.some((s) => s.memberId === who)))
        .filter((e) => !q || e.title.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [state.expenses, cat, who, q],
  );

  const groups = useMemo(() => {
    const g = new Map<string, typeof list>();
    for (const e of list) {
      const d = localDay(e.occurredAt, trip.timezone);
      g.set(d, [...(g.get(d) ?? []), e]);
    }
    return [...g.entries()];
  }, [list, trip.timezone]);

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const people = state.members;
    const rows = [
      ["Date", "Day", "Title", "Category", "Paid by", "Amount", "Currency", "FX rate", `Amount (${trip.currency})`, "Split", "Fixed", ...people.map((p) => `${p.name} share`)],
      ...state.expenses.map((e) => {
        const day = localDay(e.occurredAt, trip.timezone);
        return [
          day, dayNumber(day, trip.startDate), e.title, e.category, member(e.paidBy)?.name ?? "", fromMinor(e.amount, e.currency), e.currency, e.fxRate,
          fromMinor(e.baseAmount, trip.currency), e.splitType, e.isFixed ? "yes" : "no",
          ...people.map((p) => fromMinor(e.splits.find((s) => s.memberId === p.id)?.share ?? 0, trip.currency)),
        ];
      }),
    ];
    const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${trip.name.replace(/\W+/g, "-")}-expenses.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const total = list.reduce((a, e) => a + e.baseAmount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search expenses" className="pl-9" aria-label="Search expenses" />
        </div>
        <Select value={who} onChange={(e) => setWho(e.target.value)} className="w-auto min-w-36" aria-label="Filter by person">
          <option value="all">Everyone</option>
          {state.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id === me.id ? "Involving me" : `Involving ${m.name}`}
            </option>
          ))}
        </Select>
        <Button variant="secondary" onClick={exportCsv} disabled={!state.expenses.length}>
          <Download className="size-4" /> CSV
        </Button>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(["all", "fixed", ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={cx("shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium", cat === c ? "border-ink bg-ink text-white" : "border-slate-200 bg-white text-slate-600")}
          >
            {c === "all" ? "All" : c === "fixed" ? "Fixed costs" : CATEGORY_META[c].label}
          </button>
        ))}
      </div>

      {state.expenses.length === 0 ? (
        <Card>
          <Empty
            icon={<Receipt className="size-6" />}
            title="No expenses yet"
            action={
              !closed && (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => openExpense(null)}>Add the first expense</Button>
                  <Button variant="secondary" onClick={() => openExpense(null, { isFixed: true })}>
                    Add a booking
                  </Button>
                </div>
              )
            }
          >
            Add what people paid as you go. Bookings made in advance (hotels, cabs, tickets) can go in as fixed costs.
          </Empty>
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <Empty icon={<Search className="size-6" />} title="Nothing matches">
            Try a different filter.
          </Empty>
        </Card>
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {list.length} expense{list.length > 1 ? "s" : ""} · <b className="text-ink tabular">{money(total)}</b>
          </p>
          {groups.map(([day, items]) => (
            <section key={day}>
              <h3 className="mb-2 flex items-baseline justify-between px-1 text-sm font-semibold text-slate-600">
                <span>
                  Day {dayNumber(day, trip.startDate)} · {fmtDate(day + "T12:00:00Z", "UTC", { weekday: "short", day: "numeric", month: "short" })}
                </span>
                <span className="tabular text-slate-500">{money(items.reduce((a, e) => a + e.baseAmount, 0))}</span>
              </h3>
              <Card className="divide-y divide-slate-100 overflow-hidden">
                {items.map((e) => (
                  <ExpenseRow key={e.id} e={e} />
                ))}
              </Card>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
