import { Plus } from "lucide-react";
import { Button } from "@/components/ui";

/** Quiet text button that opens the stop sheet at a position. `hiddenSuffix` extends the accessible name. */
export function AddStopButton({ label, hiddenSuffix, onClick }: { label: string; hiddenSuffix?: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} className="-ml-3 text-muted hover:text-ink">
      <Plus className="size-4" strokeWidth={1.5} aria-hidden />
      <span>
        {label}
        {hiddenSuffix && <span className="sr-only"> {hiddenSuffix}</span>}
      </span>
    </Button>
  );
}
