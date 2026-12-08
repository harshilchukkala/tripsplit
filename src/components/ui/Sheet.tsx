"use client";

import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { IconButton } from "./Button";
import { cx } from "./cx";
import { useModal } from "./useModal";

/**
 * Bottom sheet on mobile, centred dialog on desktop. Rendered into <body> through a portal; while
 * open the rest of the page is inert, focus is trapped inside and restored on close.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  role = "dialog",
  describedBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** "alertdialog" for confirmations that interrupt the user. */
  role?: "dialog" | "alertdialog";
  /** Id of the element that explains the dialog (read out together with the title). */
  describedBy?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModal(open, panel, container, onClose);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div ref={container} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade bg-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className={cx(
          "relative flex max-h-[92dvh] w-full animate-sheet flex-col rounded-t-[var(--radius-sheet)] border border-hairline bg-canvas sm:rounded-[var(--radius-sheet)]",
          wide ? "sm:max-w-xl" : "sm:max-w-md",
        )}
      >
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-hairline-strong sm:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-4">
          <h2 id={titleId} className="font-serif text-title text-ink">
            {title}
          </h2>
          <IconButton label="Close" onClick={onClose} className="-mr-2">
            <X className="size-5" strokeWidth={1.5} />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-hairline px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
