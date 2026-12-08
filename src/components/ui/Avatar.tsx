import { cx } from "./cx";

const AVATAR_TONES = [
  "bg-avatar-1",
  "bg-avatar-2",
  "bg-avatar-3",
  "bg-avatar-4",
  "bg-avatar-5",
  "bg-avatar-6",
  "bg-avatar-7",
  "bg-avatar-8",
];

/** Up to two initials: "Riya Sharma" -> "RS", "aman" -> "A". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Tone class for a member, cycling through the palette so a member keeps the same colour everywhere. */
export function avatarTone(index: number): string {
  const n = AVATAR_TONES.length;
  return AVATAR_TONES[((index % n) + n) % n];
}

/**
 * Initials on a muted tonal circle. Decorative: the member's name is always shown next to it.
 * `index` is the member's position in the trip, so colours stay stable.
 */
export function Avatar({
  name,
  index,
  size = 32,
  faded,
  className,
}: {
  name: string;
  index: number;
  size?: number;
  faded?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-medium text-on-avatar ring-2 ring-canvas",
        avatarTone(index),
        faded && "opacity-45",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}
