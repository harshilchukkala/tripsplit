"use client";

import { createContext, useCallback, useContext, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Sheet } from "./Sheet";

export interface ConfirmOptions {
  title: string;
  /** One or two sentences on what happens if they go ahead. */
  message: string;
  /** Verb for the confirming button, e.g. "Remove stop". */
  confirmLabel: string;
  /** "danger" for destructive actions. */
  tone?: "primary" | "danger";
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(async () => false);

/**
 * Returns `confirm(options)`, which shows an in-app confirmation and resolves to true when the user
 * goes ahead. Replaces window.confirm: it follows the design, works with screen readers as an
 * alertdialog, and puts focus on the safe choice (Cancel) first.
 */
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const messageId = useId();

  const ask = useCallback<Ask>(
    (options) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false); // a newer question replaces an unanswered one
        resolver.current = resolve;
        setPending(options);
      }),
    [],
  );

  const answer = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setPending(null);
  }, []);
  const cancel = useCallback(() => answer(false), [answer]);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Sheet
        open={!!pending}
        onClose={cancel}
        title={pending?.title ?? ""}
        role="alertdialog"
        describedBy={messageId}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={cancel} autoFocus>
              Cancel
            </Button>
            <Button variant={pending?.tone === "danger" ? "danger" : "primary"} onClick={() => answer(true)}>
              {pending?.confirmLabel}
            </Button>
          </div>
        }
      >
        <p id={messageId} className="text-[15px] text-muted">
          {pending?.message}
        </p>
      </Sheet>
    </ConfirmContext.Provider>
  );
}
