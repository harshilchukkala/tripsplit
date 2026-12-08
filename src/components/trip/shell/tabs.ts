"use client";

import { useCallback, useEffect, useState } from "react";
import { LayoutDashboard, PieChart, Receipt, Route, Scale, Users, type LucideIcon } from "lucide-react";
import type { TabKey } from "../ctx";

export const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "route", label: "Route", icon: Route },
  { key: "expenses", label: "Expenses", icon: Receipt },
  { key: "balances", label: "Balances", icon: Scale },
  { key: "people", label: "People", icon: Users },
  { key: "summary", label: "Summary", icon: PieChart },
];

const isTab = (v: string): v is TabKey => TABS.some((t) => t.key === v);

/** The open tab, mirrored in the URL hash (#route, #expenses ...) so links and reloads keep it. */
export function useActiveTab() {
  const [tab, setTab] = useState<TabKey>("overview");

  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (isTab(h)) setTab(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const goTab = useCallback((t: TabKey) => {
    setTab(t);
    window.history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0 });
  }, []);

  return { tab, goTab };
}
