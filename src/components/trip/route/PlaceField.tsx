"use client";

import { useId } from "react";
import { MapPin } from "lucide-react";
import { Field, Input } from "@/components/ui";
import type { Place, PlaceSearch } from "./usePlaceSearch";

function searchStatusText({ status, places, error }: PlaceSearch): string {
  if (status === "searching") return "Searching places...";
  if (status !== "done") return "";
  if (error) return error;
  return places.length ? `${places.length} places found` : "No places found. You can still add it by name.";
}

/** Place name input with live OpenStreetMap suggestions; picking one pins the stop on the map. */
export function PlaceField({
  value,
  pinned,
  search,
  error,
  autoFocus,
  onType,
  onPick,
}: {
  value: string;
  pinned: boolean;
  search: PlaceSearch;
  error?: string;
  autoFocus?: boolean;
  onType: (name: string) => void;
  onPick: (place: Place) => void;
}) {
  const listId = useId();
  return (
    <div>
      <Field label="Place" error={error} hint={pinned ? "Pinned on the map." : "Pick a suggestion to pin it on the map (optional)."}>
        {(p) => (
          <Input
            {...p}
            autoFocus={autoFocus}
            autoComplete="off"
            value={value}
            maxLength={80}
            aria-controls={search.places.length ? listId : undefined}
            onChange={(e) => onType(e.target.value)}
            placeholder="Search a city or place"
          />
        )}
      </Field>
      <p aria-live="polite" className="mt-2 min-h-4 text-xs text-muted">
        {searchStatusText(search)}
      </p>
      {search.places.length > 0 && (
        <ul
          id={listId}
          aria-label="Place suggestions"
          className="mt-1 divide-y divide-hairline rounded-[var(--radius-control)] border border-hairline"
        >
          {search.places.map((place) => (
            <li key={`${place.lat},${place.lng}`}>
              <button
                type="button"
                onClick={() => onPick(place)}
                className="flex min-h-11 w-full items-start gap-3 px-3 py-2 text-left text-sm text-ink hover:bg-surface"
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted" strokeWidth={1.5} aria-hidden />
                <span className="line-clamp-2">{place.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
