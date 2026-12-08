"use client";

import { useMemo, useState } from "react";
import { fmtDuration } from "@/lib/time";
import type { Stop } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { StopSheet } from "./StopSheet";
import { AddStopButton } from "./AddStopButton";
import { LegRow } from "./LegRow";
import { MapPane } from "./MapPane";
import { useMediaQuery } from "@/components/ui";
import { StopItem } from "./StopItem";
import { buildLegs, fmtKm, routeTotals } from "./model";
import { useRouteActions } from "./useRouteActions";
import { useStopIdeas } from "./useStopIdeas";

/** Where the stop sheet was opened from: editing a stop, or inserting after a stop (null = at the start). */
type SheetTarget = { stop: Stop } | { after: string | null; title: string };

/** Route tab: vertical itinerary with legs between stops, plus the map. */
export function RouteTab() {
  const { state, closed } = useTripCtx();
  const { stops, legs, trip, expenses } = state;
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const actions = useRouteActions();
  const ideas = useStopIdeas(trip.id);
  const desktop = useMediaQuery("(min-width: 1024px)");

  const legInfo = useMemo(() => buildLegs(stops, legs), [stops, legs]);
  const totals = routeTotals(legInfo);
  const spentAt = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of expenses) if (e.stopId) m.set(e.stopId, (m.get(e.stopId) ?? 0) + e.baseAmount);
    return m;
  }, [expenses]);

  const last = stops[stops.length - 1];

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
      <section aria-labelledby="route-heading" className="min-w-0 py-6">
        <div className="mb-6">
          <h2 id="route-heading" className="text-label font-medium uppercase text-muted">
            Itinerary
          </h2>
          <p className="mt-1 text-sm text-muted">
            {stops.length} stops
            {totals.km > 0 && (
              <span className="tabular">
                {" "}
                · about {fmtKm(totals.km)} · {fmtDuration(totals.minutes)} travelling
              </span>
            )}
          </p>
        </div>

        {!desktop && (
          <div className="mb-6">
            <MapPane stops={stops} legs={legs} layout="mobile" />
          </div>
        )}

        {!closed && (
          <div className="mb-2">
            <AddStopButton
              label="Add a stop before the start"
              onClick={() => setSheet({ after: null, title: "Add a stop before the start" })}
            />
          </div>
        )}

        <ol>
          {stops.map((s, i) => {
            const leg = legInfo[i];
            const idea = ideas.byStop[s.id];
            return (
              <StopItem
                key={s.id}
                stop={s}
                index={i}
                count={stops.length}
                spent={spentAt.get(s.id) ?? 0}
                ideas={idea}
                busy={actions.busy === `move-${s.id}` || actions.busy === `del-${s.id}`}
                onToggleIdeas={() => (idea ? ideas.hide(s.id) : ideas.load(s.id))}
                onRefreshIdeas={() => ideas.load(s.id, true)}
                onEdit={() => setSheet({ stop: s })}
                onMove={(dir) => actions.move(i, dir)}
                onRemove={() => void actions.remove(s)}
              >
                {leg && (
                  <LegRow
                    leg={leg}
                    readOnly={closed}
                    busy={actions.busy === `leg-${leg.from.id}-${leg.to.id}`}
                    onMode={(mode) => actions.setMode(leg.from, leg.to, mode)}
                    onInsert={() => setSheet({ after: s.id, title: `Insert a stop between ${leg.from.name} and ${leg.to.name}` })}
                  />
                )}
              </StopItem>
            );
          })}
        </ol>

        {!closed && (
          <div className="mt-2">
            <AddStopButton
              label="Add a stop at the end"
              onClick={() => setSheet({ after: last?.id ?? null, title: "Add a stop at the end" })}
            />
          </div>
        )}
        <p className="mt-6 text-xs text-muted">Route changes show up for everyone in the group within a few seconds.</p>
      </section>

      {desktop && (
        <div className="py-6">
          <MapPane stops={stops} legs={legs} layout="desktop" />
        </div>
      )}

      {sheet && (
        <StopSheet
          stop={"stop" in sheet ? sheet.stop : null}
          afterStopId={"after" in sheet ? sheet.after : undefined}
          insertLabel={"title" in sheet ? sheet.title : undefined}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
