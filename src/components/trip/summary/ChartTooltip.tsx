interface TipEntry {
  name?: string | number;
  value?: unknown;
  color?: string;
  payload?: { fill?: string; label?: string };
}

/** Recharts tooltip in the app's style: canvas background, hairline border, tabular money. */
export function ChartTooltip({
  active,
  payload,
  label,
  money,
}: {
  active?: boolean;
  payload?: readonly TipEntry[];
  label?: string | number;
  money: (minor: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const heading = payload[0]?.payload?.label ?? label;
  return (
    <div className="rounded-[var(--radius-control)] border border-hairline bg-canvas px-3 py-2 text-xs">
      {heading != null && <p className="mb-1 font-medium text-ink">{heading}</p>}
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center gap-2 text-muted">
          <span aria-hidden className="size-2 rounded-full" style={{ background: p.color ?? p.payload?.fill }} />
          {p.name} <span className="money text-ink">{money(Number(p.value) || 0)}</span>
        </p>
      ))}
    </div>
  );
}
