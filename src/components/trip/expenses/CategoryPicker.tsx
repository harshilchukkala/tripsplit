"use client";

import { Label, cx } from "@/components/ui";
import { CATEGORIES, type Category } from "@/lib/types";
import { CATEGORY_META } from "../meta";

/** Quiet outline chips, one per category. The chosen one has an ink border (and aria-pressed). */
export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  return (
    <div>
      <Label>Category</Label>
      <div role="group" aria-label="Category" className="mt-2 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const M = CATEGORY_META[c];
          const on = value === c;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(c)}
              className={cx(
                "inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150",
                on ? "border-ink text-ink" : "border-hairline text-muted hover:text-ink",
              )}
            >
              <M.icon className={cx("size-4", M.text)} strokeWidth={1.5} aria-hidden />
              {M.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
