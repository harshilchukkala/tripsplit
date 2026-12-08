"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Avatar } from "@/components/ui";
import type { TripSummary } from "@/lib/money/summary";
import { NetWords } from "../balances/BalanceRow";
import { useTripCtx } from "../ctx";
import { ChartTooltip } from "./ChartTooltip";
import { AXIS_TICK_SIZE, useChartTokens } from "./chartTokens";

function LegendKey({ swatch, label }: { swatch: string; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className="size-2 rounded-full" style={{ background: swatch }} />
      {label}
    </li>
  );
}

/** Grouped bars of what each person paid vs consumed, with a legend and the full table. */
export function PaidConsumedChart({ summary }: { summary: TripSummary }) {
  const { member, memberIndex, money } = useTripCtx();
  const tokens = useChartTokens();
  const data = summary.perPerson.map((p) => ({ name: member(p.memberId)?.name ?? "Someone", Paid: p.paid, Consumed: p.consumed }));
  const tick = { fontSize: AXIS_TICK_SIZE, fill: tokens.muted };

  return (
    <figure aria-label="Paid compared with consumed, per person">
      <ul className="mb-2 flex gap-4 text-sm text-muted" aria-label="Legend">
        <LegendKey swatch={tokens["chart-paid"]} label="Paid" />
        <LegendKey swatch={tokens["chart-consumed"]} label="Consumed" />
      </ul>
      <div aria-hidden className="h-64">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barGap={2} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke={tokens["chart-grid"]} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} tick={tick} />
            <YAxis tickLine={false} axisLine={false} tick={tick} tickFormatter={(n: number) => money(n, { compact: true })} width={56} />
            <Tooltip
              cursor={{ fill: tokens.surface }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} money={money} />}
            />
            <Bar dataKey="Paid" fill={tokens["chart-paid"]} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            <Bar dataKey="Consumed" fill={tokens["chart-consumed"]} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        Each person&apos;s payments against their share of the costs. The table below lists the exact figures.
      </figcaption>
      <div role="region" aria-label="Paid and consumed per person" tabIndex={0} className="relative mt-6 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-hairline text-left text-label uppercase text-muted">
              <th scope="col" className="py-2 font-medium">
                Person
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Paid
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Consumed
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Settled
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Net
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {summary.perPerson.map((p) => {
              const name = member(p.memberId)?.name ?? "Someone";
              return (
                <tr key={p.memberId}>
                  <th scope="row" className="py-2 text-left font-normal text-ink">
                    <span className="inline-flex items-center gap-2">
                      <Avatar name={name} index={memberIndex(p.memberId)} size={24} />
                      {name}
                    </span>
                  </th>
                  <td className="money py-2 text-right text-ink">{money(p.paid)}</td>
                  <td className="money py-2 text-right text-ink">{money(p.consumed)}</td>
                  <td className="money py-2 text-right text-muted">
                    {p.sent || p.received ? money(p.sent - p.received, { sign: true }) : "none"}
                  </td>
                  <td className="py-2 text-right">
                    <NetWords net={p.net} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
