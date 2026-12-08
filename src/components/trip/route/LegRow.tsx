"use client";

import { TRAVEL_MODES, type TravelMode } from "@/lib/types";
import { MODE_META } from "../meta";
import { AddStopButton } from "./AddStopButton";
import { fmtEstimate, type LegInfo } from "./model";

/** The quiet row between two stops: travel mode, rough distance and time, and "Insert a stop". */
export function LegRow({
  leg,
  readOnly,
  busy,
  onMode,
  onInsert,
}: {
  leg: LegInfo;
  readOnly: boolean;
  busy: boolean;
  onMode: (mode: TravelMode) => void;
  onInsert: () => void;
}) {
  const Icon = MODE_META[leg.mode].icon;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm text-muted">
      <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
      <select
        aria-label={`Travel mode from ${leg.from.name} to ${leg.to.name}`}
        value={leg.mode}
        disabled={readOnly || busy}
        onChange={(e) => onMode(e.target.value as TravelMode)}
        className="-ml-2 min-h-11 cursor-pointer rounded-[var(--radius-control)] bg-transparent px-2 text-sm text-ink transition-colors duration-150 hover:bg-surface disabled:cursor-default disabled:hover:bg-transparent"
      >
        {TRAVEL_MODES.map((m) => (
          <option key={m} value={m}>
            {MODE_META[m].label}
          </option>
        ))}
      </select>
      {leg.estimate ? <span className="tabular">{fmtEstimate(leg.estimate)}</span> : <span>Distance unknown</span>}
      {!readOnly && (
        <span className="ml-auto">
          <AddStopButton label="Insert a stop" context={`between ${leg.from.name} and ${leg.to.name}`} onClick={onInsert} />
        </span>
      )}
    </div>
  );
}
