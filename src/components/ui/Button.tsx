"use client";

import type { ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "ink" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-pressed active:bg-accent-pressed",
  ink: "bg-inverse text-on-inverse hover:opacity-90 active:opacity-80",
  outline: "border border-hairline-strong text-ink hover:bg-surface active:bg-surface-2",
  ghost: "text-ink hover:bg-surface active:bg-surface-2",
  danger: "border border-hairline-strong text-owe hover:bg-owe-soft active:bg-owe-soft",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "min-h-10 px-3 text-sm",
  md: "min-h-11 px-4 text-[15px]",
  lg: "min-h-12 px-5 text-base",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean;
};

/** Flat, solid button. Defaults to type="button" so it never submits a form by accident. */
export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-[var(--radius-control)] font-medium transition-colors duration-150 ease-out disabled:pointer-events-none disabled:opacity-45",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" strokeWidth={1.5} aria-hidden />}
      {children}
    </button>
  );
}

/** Square icon-only button with a 44px hit area. `label` is required for screen readers. */
export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        "inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] text-muted transition-colors duration-150 hover:bg-surface hover:text-ink active:bg-surface-2",
        className,
      )}
    >
      {children}
    </button>
  );
}
