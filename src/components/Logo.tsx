import Link from "next/link";

export function Logo({ small }: { small?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight text-ink">
      <svg viewBox="0 0 64 64" className={small ? "size-7" : "size-8"} aria-hidden>
        <rect width="64" height="64" rx="16" fill="#0b8075" />
        <path d="M18 42c6-14 22-14 28-22" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="18" cy="42" r="5" fill="#93ead9" />
        <circle cx="46" cy="20" r="5" fill="#fff" />
      </svg>
      <span className={small ? "text-base" : "text-lg"}>TripSplit</span>
    </Link>
  );
}
