"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "tripsplit:theme";
const CHANGE_EVENT = "tripsplit:themechange";

/** Inline script for <head>: applies the saved or system theme before first paint (no flash). */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}})();`;

/** The theme currently applied to <html> (the boot script and setTheme are the only writers). */
export function currentTheme(): Theme {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Applies a theme, remembers it on this device and notifies every useTheme() subscriber. */
export function setTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: theme }));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** The active theme and a toggle. Renders "light" on the server, then the real theme after hydration. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore<Theme>(subscribe, currentTheme, () => "light");
  const toggle = useCallback(() => setTheme(currentTheme() === "dark" ? "light" : "dark"), []);
  return { theme, toggle };
}

/** Reads design-token CSS variables (`--name`) from <html>. Empty values on the server. */
export function readTokens<K extends string>(names: readonly K[]): Record<K, string> {
  const out = {} as Record<K, string>;
  if (typeof window === "undefined") return out;
  const styles = getComputedStyle(document.documentElement);
  for (const n of names) out[n] = styles.getPropertyValue(`--${n}`).trim();
  return out;
}

/**
 * Resolves design-token CSS variables to concrete colours for libraries that need strings
 * (charts, map, QR code). Re-resolves when the theme changes.
 */
export function useTokens<K extends string>(names: readonly K[]): Record<K, string> {
  const { theme } = useTheme();
  const key = names.join("|");
  // `theme` is a dependency on purpose: the variables' values change when the theme class flips.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-read the CSS variables after a theme switch
  return useMemo(() => readTokens(key.split("|") as K[]), [key, theme]);
}
