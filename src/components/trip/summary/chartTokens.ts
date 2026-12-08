"use client";

import { useTokens } from "@/lib/client/theme";

const CHART_TOKENS = [
  "cat-stay",
  "cat-food",
  "cat-transport",
  "cat-activities",
  "cat-shopping",
  "cat-other",
  "chart-bar",
  "chart-grid",
  "chart-paid",
  "chart-consumed",
  "canvas",
  "surface",
  "muted",
] as const;

/** Resolved colours for Recharts, which needs concrete strings. Follows the theme. */
export function useChartTokens() {
  return useTokens(CHART_TOKENS);
}

export const AXIS_TICK_SIZE = 12;
