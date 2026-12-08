"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/client/theme";
import { IconButton } from "./Button";

/** Switches between light and dark; the choice is remembered on this device. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <IconButton label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggle} className={className}>
      {dark ? <Sun className="size-5" strokeWidth={1.5} /> : <Moon className="size-5" strokeWidth={1.5} />}
    </IconButton>
  );
}
