import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ui";

/** Header for pages outside a trip: a way back to the trips list and the theme toggle. */
export function BackHeader() {
  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden /> Trips
      </Link>
      <ThemeToggle />
    </header>
  );
}
