"use client";

import { Field, Input, Select } from "@/components/ui";
import { COMMON_CURRENCIES, formatMoney } from "@/lib/money/currency";
import type { ExpenseForm } from "./useExpenseForm";

const FX_NOTE = {
  none: "",
  loading: "Fetching today's rate.",
  live: "Today's rate. Change it if your card used a different one.",
  manual: "No live rate right now. Enter the rate you paid.",
} as const;

/** The hero of the sheet: a large serif amount with the currency next to it, plus the exchange rate when needed. */
export function AmountField({ form, autoFocus }: { form: ExpenseForm; autoFocus?: boolean }) {
  const { values, set, errors, baseCurrency, baseAmount, fxStatus } = form;
  const foreign = values.currency !== baseCurrency;
  const currencies = [...new Set([baseCurrency, ...COMMON_CURRENCIES])];

  return (
    <div className="space-y-4">
      <Field label="Amount" error={errors.amount}>
        {(p) => (
          <div className="flex items-end gap-3 border-b border-hairline-strong pb-2">
            <input
              {...p}
              inputMode="decimal"
              autoComplete="off"
              autoFocus={autoFocus}
              value={values.amount}
              onChange={(e) => set({ amount: e.target.value })}
              placeholder="0"
              className="money min-w-0 flex-1 bg-transparent font-serif text-display text-ink outline-none placeholder:text-faint"
            />
            <Select
              aria-label="Currency"
              value={values.currency}
              onChange={(e) => set({ currency: e.target.value })}
              className="w-24 shrink-0"
            >
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </div>
        )}
      </Field>
      {foreign && (
        <Field label={`1 ${values.currency} in ${baseCurrency}`} hint={FX_NOTE[fxStatus]} error={errors.fx}>
          {(p) => (
            <div className="flex items-center gap-3">
              <Input {...p} inputMode="decimal" value={values.fx} onChange={(e) => set({ fx: e.target.value })} className="money w-32" />
              {baseAmount ? <span className="money text-sm text-muted">= {formatMoney(baseAmount, baseCurrency)}</span> : null}
            </div>
          )}
        </Field>
      )}
    </div>
  );
}
