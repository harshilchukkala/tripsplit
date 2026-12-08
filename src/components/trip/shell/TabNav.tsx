"use client";

import { cx } from "@/components/ui";
import type { TabKey } from "../ctx";
import { TABS } from "./tabs";

type Props = { tab: TabKey; onSelect: (t: TabKey) => void };

/** Desktop section tabs under the header: text with an ink underline on the current one. */
export function TopTabs({ tab, onSelect }: Props) {
  return (
    <nav aria-label="Trip sections" className="hidden md:block">
      <ul className="-mb-px flex gap-6">
        {TABS.map((t) => {
          const current = tab === t.key;
          return (
            <li key={t.key}>
              <button
                type="button"
                onClick={() => onSelect(t.key)}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "min-h-11 border-b-2 text-sm font-medium transition-colors duration-150",
                  current ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
                )}
              >
                {t.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Mobile tab bar fixed to the bottom of the screen. Solid canvas with a hairline, no blur. */
export function BottomTabs({ tab, onSelect }: Props) {
  return (
    <nav
      aria-label="Trip sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-6">
        {TABS.map((t) => {
          const current = tab === t.key;
          return (
            <li key={t.key}>
              <button
                type="button"
                onClick={() => onSelect(t.key)}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "flex min-h-14 w-full flex-col items-center justify-center gap-1 text-xs font-medium",
                  current ? "text-ink" : "text-muted",
                )}
              >
                <t.icon className="size-5" strokeWidth={current ? 2 : 1.5} aria-hidden />
                {t.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
