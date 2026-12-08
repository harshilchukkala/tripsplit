import Link from "next/link";

/** Wordmark: a small route mark (two stops joined by a path) and the name in serif. Links home. */
export function Logo({ small }: { small?: boolean }) {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-ink" aria-label="TripSplit, all trips">
      <svg
        viewBox="0 0 24 24"
        className={small ? "size-5 text-accent" : "size-6 text-accent"}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        aria-hidden
      >
        <circle cx="6" cy="17" r="2.25" />
        <circle cx="18" cy="7" r="2.25" fill="currentColor" />
        <path d="M8 15.5c3-1 4-5.5 8.2-7.2" />
      </svg>
      <span className={small ? "font-serif text-lg tracking-tight" : "font-serif text-title tracking-tight"}>TripSplit</span>
    </Link>
  );
}
