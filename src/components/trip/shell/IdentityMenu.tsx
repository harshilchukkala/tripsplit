"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Avatar, cx } from "@/components/ui";
import { getSession, setActive } from "@/lib/client/session";
import { useTripCtx } from "../ctx";

/**
 * Who you are in this trip. When this device holds several identities (the sample trip saves all
 * four people) you can switch between them to try roles and multi-person edits.
 */
export function IdentityMenu({ tripId, onSwitch }: { tripId: string; onSwitch: () => void }) {
  const { me, member, memberIndex } = useTripCtx();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const identities = Object.entries(getSession(tripId)?.tokens ?? {});
  const canSwitch = identities.length > 1;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(memberId: string) {
    setOpen(false);
    if (memberId === me.id) return;
    setActive(tripId, memberId);
    onSwitch();
    trigger.current?.focus();
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`You are ${me.name}${canSwitch ? ". Switch person" : ""}`}
        className="flex min-h-11 items-center gap-1 rounded-[var(--radius-control)] px-1 hover:bg-surface"
      >
        <Avatar name={me.name} index={memberIndex(me.id)} size={30} />
        <ChevronDown className="size-4 text-muted" strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute right-0 z-50 mt-2 w-64 animate-fade rounded-[var(--radius-surface)] border border-hairline bg-canvas p-2"
        >
          <p className="px-2 pb-2 pt-1 text-label font-medium uppercase text-muted">{canSwitch ? "View the trip as" : "Signed in as"}</p>
          <ul>
            {identities.map(([id, saved]) => {
              const m = member(id);
              const current = id === me.id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => choose(id)}
                    aria-current={current ? "true" : undefined}
                    className={cx(
                      "flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-2 text-left text-sm hover:bg-surface",
                      current && "font-medium",
                    )}
                  >
                    <Avatar name={m?.name ?? saved.name} index={memberIndex(id)} size={26} />
                    <span className="flex-1 truncate text-ink">{m?.name ?? saved.name}</span>
                    {m?.role === "admin" && <span className="text-xs text-muted">Admin</span>}
                    {current && <Check className="size-4 text-ink" strokeWidth={1.5} aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          {canSwitch && (
            <p className="px-2 pb-1 pt-2 text-xs text-muted">Sample trip: switch people to try roles and edits from several phones.</p>
          )}
        </div>
      )}
    </div>
  );
}
