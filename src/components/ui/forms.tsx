"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cx } from "./cx";

const CONTROL =
  "min-h-11 rounded-[var(--radius-control)] border border-hairline bg-surface px-3 text-[15px] text-ink placeholder:text-faint outline-none transition-colors duration-150 focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:opacity-60";

/** Matches classes that already size the control, in which case it is not stretched to full width. */
const SIZING_CLASS = /(^|\s)(w-|flex-1|min-w-|size-)/;

/** Full width unless the caller sets its own width or flex sizing. */
export const controlClass = (extra?: string) => cx(CONTROL, !SIZING_CLASS.test(extra ?? "") && "w-full", extra);

/** Props a Field hands to its control so the label, hint and error are wired up for assistive tech. */
export type FieldControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

/** Label + control + hint/error, with the hint and error linked to the control via aria-describedby. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (props: FieldControlProps) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-label font-medium uppercase text-muted">
        {label}
      </label>
      {children({ id, "aria-describedby": note ? noteId : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={noteId} className={cx("mt-1.5 text-xs", error ? "text-owe" : "text-muted")} role={error ? "alert" : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={controlClass(props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(controlClass(props.className), "pr-8")} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(controlClass(props.className), "min-h-20 py-2.5")} />;
}

/** Checkbox row with a 44px tap target; the whole row is the label. */
export function Checkbox({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-2", disabled && "cursor-not-allowed opacity-50")}>
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="text-sm">
        <span className="font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}

/** Segmented control for a single choice, with radio semantics. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("inline-flex rounded-[var(--radius-control)] bg-surface p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-9 flex-1 rounded-[8px] px-3 text-sm font-medium transition-colors duration-150",
            value === o.value ? "bg-canvas text-ink ring-1 ring-hairline" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small uppercase label used above groups that are not form fields. */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("text-label font-medium uppercase text-muted", className)}>{children}</span>;
}
