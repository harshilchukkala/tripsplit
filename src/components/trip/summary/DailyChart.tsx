"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TripSummary } from "@/lib/money/summary";
import { addDays, fmtDay } from "@/lib/time";
import { useTripCtx } from "../ctx";
import { ChartTooltip } from "./ChartTooltip";
import { AXIS_TICK_SIZE, useChartTokens } from "./chartTokens";

interface DayPoint {
  name: string;
  label: string;
  Spent: number;
}

/** One bar per trip day (plus any later day with spending). Spending before Day 1 is noted below. */
function dayPoints(summary: TripSummary, days: number, startDate: string): DayPoint[] {
  const span = Math.max(days, ...summary.byDay.map((d) => d.dayNo));
  return Array.from({ length: span }, (_, i) => {
    const amount = summary.byDay.find((x) => x.dayNo === i + 1)?.amount ?? 0;
    return { name: `Day ${i + 1}`, label: `Day ${i + 1} · ${fmtDay(addDays(startDate, i))}`, Spent: amount };
  }).filter((d, i) => i < days || d.Spent > 0);
}

/** Day-wise spending bars with an equivalent hidden table and a one-line caption. */
export function DailyChart({ summary, days }: { summary: TripSummary; days: number }) {
  const { state, money } = useTripCtx();
  const tokens = useChartTokens();
  const data = dayPoints(summary, days, state.trip.startDate);
  const peak = data.reduce<DayPoint | null>((m, d) => (!m || d.Spent > m.Spent ? d : m), null);
  const beforeTrip = summary.byDay.filter((d) => d.dayNo < 1).reduce((a, d) => a + d.amount, 0);
  const tick = { fontSize: AXIS_TICK_SIZE, fill: tokens.muted };

  return (
    <figure aria-label="Spending per day">
      <div aria-hidden className="h-56">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke={tokens["chart-grid"]} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} tick={tick} />
            <YAxis tickLine={false} axisLine={false} tick={tick} tickFormatter={(n: number) => money(n, { compact: true })} width={56} />
            <Tooltip
              cursor={{ fill: tokens.surface }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} money={money} />}
            />
            <Bar dataKey="Spent" fill={tokens["chart-bar"]} radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Spending per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Spent</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.name}>
              <th scope="row">{d.label}</th>
              <td>{money(d.Spent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-4 text-sm text-muted">
        {peak && peak.Spent > 0 ? `Highest on ${peak.label}: ${money(peak.Spent)}.` : "No spending on trip days yet."}
        {beforeTrip > 0 && ` Plus ${money(beforeTrip)} booked before the trip started.`}
      </figcaption>
    </figure>
  );
}
