"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";
import { cx } from "./cx";

/** Duration of the count-up when a figure changes. */
const COUNT_MS = 450;

const easeOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);

/**
 * A money figure that counts smoothly to its new value when it changes. Screen readers get only the
 * final value; the animated text is hidden from them. Formatting is delegated to `format`, so
 * currency rules stay in one place.
 */
export function Amount({
  value,
  format,
  className,
  animate = true,
}: {
  value: number;
  format: (minor: number) => string;
  className?: string;
  animate?: boolean;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const still = !animate || reducedMotion;
  const [shown, setShown] = useState(value);
  /** Where the next animation starts from: the figure currently on screen. */
  const from = useRef(value);

  useEffect(() => {
    const a = from.current;
    let raf = 0;
    if (still || a === value) {
      from.current = value;
      raf = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(raf);
    }
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / COUNT_MS);
      const next = Math.round(a + (value - a) * easeOutCubic(p));
      from.current = next;
      setShown(next);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, still]);

  const display = still ? value : shown;
  return (
    <span className={cx("money", className)}>
      <span aria-hidden>{format(display)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
