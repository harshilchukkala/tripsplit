"use client";

import type { ReactNode } from "react";
import { Lightbulb, Receipt } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { fmtDuration } from "@/lib/time";
import type { Stop } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { IdeasPanel } from "./IdeasPanel";
import { StopActions } from "./StopActions";
import { fmtStopTime } from "./model";
import type { IdeasState } from "./useStopIdeas";

interface StopItemProps {
  stop: Stop;
  index: number;
  count: number;
  /** Base-currency minor units of expenses tagged to this stop. */
  spent: number;
  ideas: IdeasState | undefined;
  busy: boolean;
  onToggleIdeas: () => void;
  onRefreshIdeas: () => void;
  onEdit: () => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  /** Rendered under the stop, on the same spine (the leg to the next stop). */
  children?: ReactNode;
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex gap-1">
      <dt className="text-muted">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

/** The numbered circle on the route spine; the spine stops at the first and last stop. */
function StopMarker({ number, isFirst, isLast }: { number: number; isFirst: boolean; isLast: boolean }) {
  return (
    <>
      <span
        aria-hidden
        className={cx("absolute left-4 w-px -translate-x-1/2 bg-hairline-strong", isFirst ? "top-4" : "top-0", isLast ? "h-4" : "bottom-0")}
      />
      <span
        aria-hidden
        className={cx(
          "relative flex size-8 items-center justify-center rounded-full border text-sm font-medium tabular",
          isFirst || isLast ? "border-accent bg-accent text-on-accent" : "border-ink bg-canvas text-ink",
        )}
      >
        {number}
      </span>
    </>
  );
}

/** Arrival, departure, length of stay and money spent at the stop, each only when known. */
function StopFacts({ stop, spent }: { stop: Stop; spent: number }) {
  const { state, money } = useTripCtx();
  const tz = state.trip.timezone;
  return (
    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {stop.arriveAt && <Fact term="Arrive">{fmtStopTime(stop.arriveAt, tz)}</Fact>}
      {stop.departAt && <Fact term="Leave">{fmtStopTime(stop.departAt, tz)}</Fact>}
      {!!stop.stayMinutes && stop.stayMinutes > 0 && <Fact term="Stay">{fmtDuration(stop.stayMinutes)}</Fact>}
      {spent > 0 && (
        <Fact term="Spent here">
          <span className="money">{money(spent)}</span>
        </Fact>
      )}
    </dl>
  );
}

/** One stop on the itinerary: numbered marker on the spine, details, actions and ideas. */
export function StopItem({
  stop,
  index,
  count,
  spent,
  ideas,
  busy,
  onToggleIdeas,
  onRefreshIdeas,
  onEdit,
  onMove,
  onRemove,
  children,
}: StopItemProps) {
  const { closed, openExpense } = useTripCtx();
  const isFirst = index === 0;
  const isLast = index === count - 1;
  const ideasId = `ideas-${stop.id}`;

  return (
    <li className={cx("relative grid grid-cols-[2rem_1fr] gap-x-4", busy && "opacity-60")}>
      <StopMarker number={index + 1} isFirst={isFirst} isLast={isLast} />
      <div className="min-w-0 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {(isFirst || (isLast && count > 1)) && (
              <p className="text-label font-medium uppercase text-muted">{isFirst ? "Start" : "End"}</p>
            )}
            <h3 className="font-serif text-title text-ink">
              <span className="sr-only">Stop {index + 1}: </span>
              {stop.name}
            </h3>
          </div>
          {!closed && (
            <StopActions
              stop={stop}
              canMoveEarlier={index > 0}
              canMoveLater={!isLast}
              canRemove={count > 2}
              disabled={busy}
              onEdit={onEdit}
              onMove={onMove}
              onRemove={onRemove}
            />
          )}
        </div>
        <StopFacts stop={stop} spent={spent} />
        {stop.notes && <p className="mt-2 max-w-prose whitespace-pre-line text-sm text-muted">{stop.notes}</p>}
        <div className="-ml-3 mt-2 flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" onClick={onToggleIdeas} aria-expanded={!!ideas} aria-controls={ideas ? ideasId : undefined}>
            <Lightbulb className="size-4" strokeWidth={1.5} aria-hidden />
            {ideas ? "Hide ideas" : "Places & food ideas"}
          </Button>
          {!closed && (
            <Button variant="ghost" size="sm" onClick={() => openExpense(null, { stopId: stop.id })}>
              <Receipt className="size-4" strokeWidth={1.5} aria-hidden />
              Add expense here
            </Button>
          )}
        </div>
        {ideas && <IdeasPanel id={ideasId} stopName={stop.name} state={ideas} onRefresh={onRefreshIdeas} />}
        {children}
      </div>
    </li>
  );
}
