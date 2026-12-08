"use client";

import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "tripsplit:theme";
const EVENT = "tripsplit:themechange";

/** Inline script for <head>: applies the saved or system theme before first paint (no flash). */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}})();`;

function currentTheme(): Theme {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: theme }));
}

export function useTheme() {
  const [theme, set] = useState<Theme>("light");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync with the class applied by the boot script
    set(currentTheme());
    const on = () => set(currentTheme());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  const toggle = useCallback(() => setTheme(currentTheme() === "dark" ? "light" : "dark"), []);
  return { theme, toggle };
}

function readTokens<K extends string>(names: readonly K[]): Record<K, string> {
  const out = {} as Record<K, string>;
  if (typeof window === "undefined") return out;
  const cs = getComputedStyle(document.documentElement);
  for (const n of names) out[n] = cs.getPropertyValue(`--${n}`).trim();
  return out;
}

/**
 * Resolve design-token CSS variables to concrete colours for libraries that need strings
 * (charts, map, QR). Re-resolves when the theme changes.
 */
export function useTokens<K extends string>(names: readonly K[]): Record<K, string> {
  const { theme } = useTheme();
  const key = names.join("|");
  const [values, setValues] = useState<Record<K, string>>(() => readTokens(names));
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- recompute after the theme class flips
    setValues(readTokens(key.split("|") as K[]));
  }, [key, theme]);
  return values;
}
