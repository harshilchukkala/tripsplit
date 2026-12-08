"use client";

import { Rows, Section } from "@/components/ui";
import type { Transfer } from "@/lib/money/settle";
import { TransferLine } from "../balances/TransferLine";
import { useTripCtx } from "../ctx";

/** Minimum set of payments that squares everyone up (recorded payments already deducted). */
export function SettlementPlan({ transfers }: { transfers: Transfer[] }) {
  const { state } = useTripCtx();
  const count = transfers.length;
  return (
    <Section
      title="Settlement plan"
      action={
        count > 0 ? (
          <span className="text-sm text-muted">
            {count} payment{count === 1 ? "" : "s"}
          </span>
        ) : undefined
      }
    >
      {count === 0 ? (
        <p className="text-[15px] text-muted">
          {state.expenses.length ? "You're square with everyone." : "Add expenses to see the settlement."}
        </p>
      ) : (
        <>
          <Rows>
            {transfers.map((t) => (
              <li key={`${t.from}-${t.to}`} className="py-2">
                <TransferLine transfer={t} />
              </li>
            ))}
          </Rows>
          <p className="mt-4 max-w-prose text-xs text-muted">
            Debts are simplified to the fewest possible payments, so circular debts cancel out. Recorded payments are already deducted;
            record new ones in Balances.
          </p>
        </>
      )}
    </Section>
  );
}
