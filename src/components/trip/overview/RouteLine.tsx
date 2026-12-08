"use client";

import { Fragment } from "react";
import { Button, Section } from "@/components/ui";
import { useTripCtx } from "../ctx";
import { MODE_META } from "../meta";

/** The route on one line: "Delhi, by train, Jaipur, by car, Ajmer ..." with mode icons. */
export function RouteLine() {
  const { state, goTab } = useTripCtx();
  const { stops, legs } = state;
  const modeOf = (a: string, b: string) => legs.find((l) => l.fromStopId === a && l.toStopId === b)?.mode ?? "car";
  return (
    <Section
      title={`Route · ${stops.length} ${stops.length === 1 ? "stop" : "stops"}`}
      action={
        <Button variant="ghost" onClick={() => goTab("route")}>
          Edit route
        </Button>
      }
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-ink">
        {stops.map((s, i) => {
          const next = stops[i + 1];
          const mode = next ? MODE_META[modeOf(s.id, next.id)] : null;
          return (
            <Fragment key={s.id}>
              <span>{s.name}</span>
              {mode && (
                <span className="inline-flex items-center text-muted">
                  <mode.icon className="size-4" strokeWidth={1.5} aria-hidden />
                  <span className="sr-only">, by {mode.label.toLowerCase()}, to</span>
                </span>
              )}
            </Fragment>
          );
        })}
      </p>
    </Section>
  );
}
