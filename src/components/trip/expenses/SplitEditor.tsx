"use client";

import { Avatar, Checkbox, Input, Label, Segmented, cx } from "@/components/ui";
import { formatMoney } from "@/lib/money/currency";
import type { SplitType } from "@/lib/types";
import { useTripCtx } from "../ctx";
import { SPLIT_OPTIONS } from "./formModel";
import type { ParticipantRow } from "./formModel";
import type { ExpenseForm } from "./useExpenseForm";

const WEIGHT_NAME: Record<Exclude<SplitType, "equal">, string> = { exact: "amount", percent: "percent", shares: "shares" };

/** "Joined after this expense" from "Neha joined after this expense". */
const reasonText = (reason: string, name: string) => reason.replace(`${name} `, "").replace(/^./, (c) => c.toUpperCase());

/** Live status under the list: what is left to assign, or that it adds up. */
function Remaining({ form }: { form: ExpenseForm }) {
  const { remaining, values, rows } = form;
  const count = rows.filter((r) => r.included).length;
  let text: string;
  let tone = "text-muted";
  if (remaining?.kind === "exact") {
    const left = remaining.left;
    text =
      left === 0
        ? "Adds up."
        : left > 0
          ? `${formatMoney(left, values.currency)} left to assign`
          : `${formatMoney(-left, values.currency)} more than the amount`;
    tone = left === 0 ? "text-owed" : "text-warn";
  } else if (remaining?.kind === "percent") {
    text =
      remaining.left === 0
        ? "Adds up to 100%."
        : remaining.left > 0
          ? `${remaining.left}% left to assign`
          : `${-remaining.left}% over 100%`;
    tone = remaining.left === 0 ? "text-owed" : "text-warn";
  } else {
    text = count === 1 ? "On one person." : `Split between ${count} people.`;
  }
  return (
    <p role="status" className={cx("money text-sm", tone)}>
      {text}
    </p>
  );
}

/** Why someone is greyed out, and whether only an admin can tick them. */
function personNote({ member, included, reason, locked }: ParticipantRow): string | undefined {
  if (!reason) return undefined;
  if (included) return "Included by admin override";
  const why = reasonText(reason, member.name);
  return locked ? `${why}. Only an admin can include them.` : why;
}

/** Exact amount, percent or share count for one person (not shown for equal splits). */
function WeightInput({ name, memberId, form }: { name: string; memberId: string; form: ExpenseForm }) {
  const { values, set } = form;
  const { splitType, weights } = values;
  if (splitType === "equal") return null;
  return (
    <span className="flex items-center gap-1">
      <Input
        aria-label={`${name}'s ${WEIGHT_NAME[splitType]}`}
        inputMode="decimal"
        value={weights[memberId] ?? ""}
        placeholder={splitType === "shares" ? "1" : "0"}
        onChange={(e) => set({ weights: { ...weights, [memberId]: e.target.value } })}
        className="money w-20 text-right"
      />
      {splitType === "percent" && (
        <span className="text-sm text-muted" aria-hidden>
          %
        </span>
      )}
    </span>
  );
}

function PersonRow({ row, form }: { row: ParticipantRow; form: ExpenseForm }) {
  const { memberIndex, me } = useTripCtx();
  const { values, toggleMember, baseCurrency } = form;
  const { member: m, included, reason, locked, share } = row;
  const shareText = !included ? "" : share !== undefined ? formatMoney(share, baseCurrency) : "–";

  return (
    <li className={cx("flex items-center gap-3 py-1", reason && !included && "text-muted")}>
      <Avatar name={m.name} index={memberIndex(m.id)} size={28} faded={!!reason && !included} />
      <div className="min-w-0 flex-1">
        <Checkbox
          checked={included}
          disabled={locked}
          onChange={() => toggleMember(m.id)}
          label={
            <>
              {m.name}
              {m.id === me.id && <span className="font-normal text-muted"> (you)</span>}
              {m.id === values.paidBy && <span className="font-normal text-muted"> · paid</span>}
            </>
          }
          description={personNote(row)}
        />
      </div>
      {included && <WeightInput name={m.name} memberId={m.id} form={form} />}
      <span className="money w-24 shrink-0 text-right text-sm text-ink">{shareText}</span>
    </li>
  );
}

/** Split method, who is in, their weights and the live per-person preview. */
export function SplitEditor({ form }: { form: ExpenseForm }) {
  const { values, set, rows, errors, peopleTouched, resetPeople } = form;
  return (
    <fieldset>
      <legend className="sr-only">Split</legend>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Label>Split</Label>
        <Segmented label="Split method" value={values.splitType} onChange={(v) => set({ splitType: v })} options={SPLIT_OPTIONS} />
      </div>
      <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
        {rows.map((r) => (
          <PersonRow key={r.member.id} row={r} form={form} />
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Remaining form={form} />
        {peopleTouched ? (
          <button type="button" onClick={resetPeople} className="min-h-11 text-sm font-medium text-ink underline underline-offset-4">
            Reset to people present at that time
          </button>
        ) : (
          <span className="text-xs text-muted">Everyone on the trip at that date and time.</span>
        )}
      </div>
      {errors.split && (
        <p role="alert" className="mt-2 text-xs text-owe">
          {errors.split}
        </p>
      )}
    </fieldset>
  );
}
