"use client";

import { useId, useState } from "react";
import dynamic from "next/dynamic";
import { Map as MapIcon } from "lucide-react";
import { Button, Skeleton, Surface } from "@/components/ui";
import type { Leg, Stop } from "@/lib/types";

const RouteMap = dynamic(() => import("./RouteMap"), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

/** Text alternative for the map: the route in order and how many stops are pinned. */
function describeRoute(stops: Stop[]): string {
  const pinned = stops.filter((s) => s.lat != null && s.lng != null).length;
  return `Route map: ${stops.map((s) => s.name).join(", then ")}. ${pinned} of ${stops.length} stops are pinned.`;
}

function MapBody({ stops, legs }: { stops: Stop[]; legs: Leg[] }) {
  const located = stops.some((s) => s.lat != null && s.lng != null);
  if (!located) {
    return (
      <Surface className="flex h-full items-end p-4">
        <p className="max-w-xs text-sm text-muted">
          Pick places from the search suggestions when adding stops to see the route on the map.
        </p>
      </Surface>
    );
  }
  return (
    <figure className="h-full overflow-hidden rounded-[var(--radius-surface)] border border-hairline">
      <RouteMap stops={stops} legs={legs} />
      <figcaption className="sr-only">{describeRoute(stops)}</figcaption>
    </figure>
  );
}

/** Map of the route: a sticky right pane on desktop, a collapsible block on mobile. Mount only one of them. */
export function MapPane({ stops, legs, layout }: { stops: Stop[]; legs: Leg[]; layout: "desktop" | "mobile" }) {
  const [open, setOpen] = useState(false);
  const regionId = useId();

  if (layout === "desktop") {
    return (
      <aside aria-label="Route map" className="sticky top-24 h-[calc(100dvh-8rem)]">
        <MapBody stops={stops} legs={legs} />
      </aside>
    );
  }
  return (
    <div>
      <Button variant="outline" size="sm" aria-expanded={open} aria-controls={regionId} onClick={() => setOpen((v) => !v)}>
        <MapIcon className="size-4" strokeWidth={1.5} aria-hidden />
        {open ? "Hide map" : "Show map"}
      </Button>
      <div id={regionId} hidden={!open} className="mt-4 h-64">
        {open && <MapBody stops={stops} legs={legs} />}
      </div>
    </div>
  );
}
