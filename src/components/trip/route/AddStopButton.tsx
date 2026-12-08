import { Plus } from "lucide-react";
import { Button } from "@/components/ui";

/**
 * Quiet text button that opens the stop sheet at a position. `context` makes the accessible name
 * unique where the same visible label repeats ("Insert a stop between Jaipur and Pushkar").
 */
export function AddStopButton({ label, context, onClick }: { label: string; context?: string; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={context ? `${label} ${context}` : undefined}
      className="-ml-3 text-muted hover:text-ink"
    >
      <Plus className="size-4" strokeWidth={1.5} aria-hidden />
      {label}
    </Button>
  );
}
