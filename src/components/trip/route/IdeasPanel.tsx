import { RefreshCw } from "lucide-react";
import { Button, Surface } from "@/components/ui";
import type { IdeasState } from "./useStopIdeas";

function IdeaList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-1 text-label font-medium uppercase text-muted">{title}</h4>
      <ul className="space-y-1 text-sm text-ink">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

/** Place, food and tip suggestions for one stop, on a quiet tonal surface. */
export function IdeasPanel({ id, stopName, state, onRefresh }: { id: string; stopName: string; state: IdeasState; onRefresh: () => void }) {
  return (
    <Surface id={id} className="mt-3 p-4" aria-live="polite" aria-busy={state.status === "loading"}>
      {state.status === "loading" && <p className="text-sm text-muted">Finding places and food in {stopName}...</p>}
      {state.status === "error" && <p className="text-sm text-muted">{state.message}</p>}
      {state.status === "ready" && (
        <>
          {state.ideas.summary && <p className="text-sm text-ink">{state.ideas.summary}</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <IdeaList title="Places to visit" items={state.ideas.places} />
            <IdeaList title="Local food" items={state.ideas.food} />
          </div>
          {state.ideas.tips.length > 0 && (
            <div className="mt-4">
              <IdeaList title="Tips" items={state.ideas.tips} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2">
            <p className="text-xs text-muted">
              {state.ideas.stayHint ? `Suggested stay: ${state.ideas.stayHint}. ` : ""}
              {state.ideas.source === "gemini" ? "Suggested by Gemini" : "From the built-in guide"}. Suggestions only.
            </p>
            <Button variant="ghost" size="sm" onClick={onRefresh} className="-mr-3">
              <RefreshCw className="size-4" strokeWidth={1.5} aria-hidden /> Refresh
            </Button>
          </div>
        </>
      )}
    </Surface>
  );
}
