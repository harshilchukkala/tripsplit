"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx";
import { useIsClient } from "./useIsClient";
import { KEEP_ACTIVE_ATTR } from "./useModal";

export type ToastKind = "success" | "error" | "info";
type Toast = { id: number; kind: ToastKind; text: string };

/** How long a toast stays up. Errors stay longer so they can be read. */
const TOAST_MS: Record<ToastKind, number> = { success: 3200, info: 3200, error: 6000 };
/** At most this many toasts are shown at once; older ones are dropped. */
const MAX_TOASTS = 3;

const ToastContext = createContext<(kind: ToastKind, text: string) => void>(() => {});

/** Returns `toast(kind, text)`. Errors are announced assertively, everything else politely. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const isClient = useIsClient();

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const push = useCallback((kind: ToastKind, text: string) => {
    const id = ++nextId.current;
    setToasts((list) => [...list.slice(-(MAX_TOASTS - 1)), { id, kind, text }]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setToasts((list) => list.filter((t) => t.id !== id));
    }, TOAST_MS[kind]);
    timers.current.add(timer);
  }, []);

  // Portalled to <body> and marked keep-active so toasts are still announced while a sheet is open.
  const region = (
    <div
      {...{ [KEEP_ACTIVE_ATTR]: "" }}
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className={cx(
            "pointer-events-auto w-full max-w-sm animate-sheet rounded-[var(--radius-control)] px-4 py-3 text-sm",
            t.kind === "error" ? "bg-owe text-on-accent" : "bg-inverse text-on-inverse",
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      {isClient && createPortal(region, document.body)}
    </ToastContext.Provider>
  );
}
