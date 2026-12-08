import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import { addDays, fmtDay } from "@/lib/time";

export type AsOf = number | "now";

function Chip({ pressed, onClick, children, future }: { pressed: boolean; onClick: () => void; children: ReactNode; future?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        "min-h-10 shrink-0 rounded-[var(--radius-control)] border px-3 text-sm transition-colors duration-150",
        pressed ? "border-inverse bg-inverse text-on-inverse" : "border-hairline text-muted hover:text-ink",
        future && !pressed && "text-faint",
      )}
    >
      {children}
    </button>
  );
}

/** "Now, Day 1 ... Day N" toggle chips for viewing balances as they stood at the end of a day. */
export function AsOfSelector({
  value,
  onChange,
  days,
  startDate,
  today,
}: {
  value: AsOf;
  onChange: (v: AsOf) => void;
  days: number;
  startDate: string;
  today: number;
}) {
  return (
    <div role="group" aria-label="Show balances as of" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      <Chip pressed={value === "now"} onClick={() => onChange("now")}>
        Now
      </Chip>
      {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
        <Chip key={d} pressed={value === d} onClick={() => onChange(d)} future={d > today}>
          Day {d}
          <span className="sr-only">, end of {fmtDay(addDays(startDate, d - 1))}</span>
        </Chip>
      ))}
    </div>
  );
}
