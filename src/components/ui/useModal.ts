"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

/** Elements marked with this attribute (toasts) stay available to assistive tech while a modal is open. */
export const KEEP_ACTIVE_ATTR = "data-modal-keep-active";

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Open modals, innermost last. Only the innermost one reacts to Escape and Tab. */
const openModals: object[] = [];

function focusablesIn(root: HTMLElement | null): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => !el.hasAttribute("disabled"));
}

/**
 * Makes `panel` behave as a modal while `open`:
 * - everything else on the page is made `inert` (not focusable, hidden from screen readers),
 * - focus moves into the panel ([autofocus] first) and Tab / Shift+Tab wrap inside it,
 * - Escape calls `onClose`, page scroll is locked,
 * - on close, focus returns to whatever had it before.
 * `container` is the panel's top-level wrapper (a direct child of <body>), which is left active.
 * The setup runs once per opening: a new `onClose` identity on re-render does not move focus.
 * Modals can stack (a confirmation over a sheet): only the innermost one handles the keyboard.
 */
export function useModal(
  open: boolean,
  panel: RefObject<HTMLElement | null>,
  container: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!open) return;
    const self = {};
    openModals.push(self);
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const madeInert: Element[] = [];
    for (const el of document.body.children) {
      if (el === container.current || el.hasAttribute(KEEP_ACTIVE_ATTR) || el.hasAttribute("inert")) continue;
      el.setAttribute("inert", "");
      madeInert.push(el);
    }

    if (!panel.current?.contains(document.activeElement)) {
      (panel.current?.querySelector<HTMLElement>("[autofocus]") ?? focusablesIn(panel.current)[0])?.focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (openModals.at(-1) !== self) return;
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusablesIn(panel.current);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      openModals.splice(openModals.indexOf(self), 1);
      for (const el of madeInert) el.removeAttribute("inert");
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [open, panel, container]);
}
