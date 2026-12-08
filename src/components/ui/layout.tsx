"use client";

import { useId, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx";

/** A titled block separated by whitespace, not a card. The title labels the section landmark. */
export function Section({
  title,
  action,
  children,
  className,
  id,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={title ? headingId : undefined} id={id} className={cx("py-6", className)}>
      {(title || action) && (
        <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
          {title && (
            <h2 id={headingId} className="text-label font-medium uppercase text-muted">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Tonal surface for the rare places a container is needed. No shadow. */
export function Surface({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("rounded-[var(--radius-surface)] bg-surface", className)}>
      {children}
    </div>
  );
}

/** List with hairline dividers between rows. */
export function Rows({ children, className, as: As = "ul" }: { children: ReactNode; className?: string; as?: "ul" | "ol" | "div" }) {
  return <As className={cx("divide-y divide-hairline border-y border-hairline", className)}>{children}</As>;
}

/** Loading placeholder block; hidden from assistive tech. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skeleton", className)} />;
}

/** Empty state: one quiet line of copy and at most one action. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-10">
      <p className="text-[15px] text-muted">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
