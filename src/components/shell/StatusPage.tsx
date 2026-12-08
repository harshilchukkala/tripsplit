import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";

/**
 * Full-page message for errors and missing pages: the logo, one serif heading, one quiet line of
 * copy and at most two actions. Used by not-found, error and global-error.
 */
export function StatusPage({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto w-full max-w-5xl px-6 py-4">
        <Logo />
      </header>
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
        <h1 className="font-serif text-headline text-ink">{title}</h1>
        <p className="mt-4 text-[15px] text-muted">{children}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {actions}
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-hairline-strong px-4 text-[15px] font-medium text-ink hover:bg-surface"
          >
            Go to your trips
          </Link>
        </div>
      </main>
    </div>
  );
}
