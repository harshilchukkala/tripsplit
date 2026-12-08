"use client";

import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { TripSummary } from "@/lib/money/summary";
import { useTripCtx } from "../ctx";
import { CATEGORY_META } from "../meta";
import { ChartTooltip } from "./ChartTooltip";
import { useChartTokens } from "./chartTokens";

const pct = (part: number, total: number) => Math.round((part / total) * 100);

/** Thin category donut beside a table (category, %, amount), so colour is never the only signal. */
export function CategoryChart({ summary }: { summary: TripSummary }) {
  const { money } = useTripCtx();
  const tokens = useChartTokens();
  const { byCategory, total } = summary;
  const top = byCategory[0];
  const data = byCategory.map((c) => ({
    name: CATEGORY_META[c.category].label,
    value: c.amount,
    fill: tokens[CATEGORY_META[c.category].token],
  }));

  return (
    <figure aria-label="Spending by category">
      <div className="grid items-center gap-6 sm:grid-cols-[176px_1fr]">
        <div aria-hidden className="size-44">
          <ResponsiveContainer>
            <PieChart accessibilityLayer={false}>
              <Pie
                rootTabIndex={-1}
                data={data}
                dataKey="value"
                innerRadius={68}
                outerRadius={84}
                stroke={tokens.canvas}
                strokeWidth={2}
                isAnimationActive={false}
              />
              <Tooltip content={(p) => <ChartTooltip active={p.active} payload={p.payload} money={money} />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <table className="w-full text-sm">
          <thead className="sr-only">
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Share</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {byCategory.map((c) => {
              const meta = CATEGORY_META[c.category];
              return (
                <tr key={c.category}>
                  <th scope="row" className="py-2 text-left font-normal text-ink">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className={`size-2 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </span>
                  </th>
                  <td className="money py-2 text-right text-muted">{pct(c.amount, total)}%</td>
                  <td className="money py-2 text-right text-ink">{money(c.amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {top && (
        <figcaption className="mt-4 text-sm text-muted">
          {CATEGORY_META[top.category].label} is the largest share at {pct(top.amount, total)}%, {money(top.amount)} of {money(total)}.
        </figcaption>
      )}
    </figure>
  );
}
