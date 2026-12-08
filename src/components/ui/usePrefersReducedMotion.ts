"use client";

import { useMediaQuery } from "./useMediaQuery";

/** True when the user asked the OS for less motion. False on the server. */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
