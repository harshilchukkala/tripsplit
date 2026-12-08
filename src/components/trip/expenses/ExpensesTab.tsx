"use client";

import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button, Empty, Field, Input, Select, cx } from "@/components/ui";
import { CATEGORIES, type Category, type Expense } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { CATEGORY_META } from "../meta";
import { ExpenseDayList } from "./ExpenseDayList";
import { downloadText, expensesCsv } from "./csv";

type CategoryFilter = Category | "all" | "fixed";
const FILTERS: CategoryFilter[] = ["all", "fixed", ...CATEGORIES];
const filterLabel = (c: CategoryFilter) => (c === "all" ? "All" : c === "fixed" ? "Fixed costs" : CATEGORY_META[c].label);

/** Apply the search, person and category filters; newest first. */
function filterExpenses(list: Expense[], { cat, who, q }: { cat: CategoryFilter; who: string; q: string }): Expense[] {
  const needle = q.trim().toLowerCase();
  return list
    .filter((e) => (cat === "all" ? true : cat === "fixed" ? e.isFixed : e.category === cat))
    .filter((e) => who === "all" || e.paidBy === who || e.splits.some((s) => s.memberId === who))
    .filter((e) => !needle || e.title.toLowerCase().includes(needle))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

/** All expenses with search, filters and CSV export, grouped by day. */
export function ExpensesTab() {
  const { state, me, money, openExpense, closed } = useTripCtx();
  const { trip } = state;
  const [cat, setCat] = useState<CategoryFilter>("all");
  const [who, setWho] = useState("all");
  const [q, setQ] = useState("");

  const list = useMemo(() => filterExpenses(state.expenses, { cat, who, q }), [state.expenses, cat, who, q]);
  const total = list.reduce((a, e) => a + e.baseAmount, 0);
  const filtered = cat !== "all" || who !== "all" || q.trim() !== "";

  if (state.expenses.length === 0) {
    return <Empty action={!closed && <Button onClick={() => openExpense(null)}>Add expense</Button>}>Nothing logged yet.</Empty>;
  }

  return (
    <div className="py-6">
      <div className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <Field label="Search">
          {(p) => (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                strokeWidth={1.5}
                aria-hidden
              />
              <Input
                {...p}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Dinner, cab, Udaipur"
                className="pl-9"
              />
            </div>
          )}
        </Field>
        <Field label="Person">
          {(p) => (
            <Select {...p} value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="all">Everyone</option>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === me.id ? "Involving you" : `Involving ${m.name}`}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button variant="outline" onClick={() => downloadText(`${trip.name.replace(/\W+/g, "-")}-expenses.csv`, expensesCsv(state))}>
          <Download className="size-4" strokeWidth={1.5} aria-hidden /> Export CSV
        </Button>
      </div>

      <div role="group" aria-label="Category" className="no-scrollbar -mx-6 mt-4 flex gap-2 overflow-x-auto px-6">
        {FILTERS.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={cx(
              "min-h-11 shrink-0 rounded-[var(--radius-control)] border px-4 text-sm font-medium transition-colors duration-150",
              cat === c ? "border-ink text-ink" : "border-hairline text-muted hover:text-ink",
            )}
          >
            {filterLabel(c)}
          </button>
        ))}
      </div>

      <p className="mt-6 text-sm text-muted" role="status">
        {list.length} {list.length === 1 ? "expense" : "expenses"} · <span className="money text-ink">{money(total)}</span>
      </p>

      {list.length === 0 ? (
        <Empty
          action={
            filtered && (
              <Button
                variant="outline"
                onClick={() => {
                  setCat("all");
                  setWho("all");
                  setQ("");
                }}
              >
                Clear filters
              </Button>
            )
          }
        >
          Nothing matches these filters.
        </Empty>
      ) : (
        <div className="mt-6">
          <ExpenseDayList expenses={list} />
        </div>
      )}
    </div>
  );
}
