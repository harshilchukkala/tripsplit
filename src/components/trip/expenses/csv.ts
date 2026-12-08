import type { TripState } from "@/lib/types";
import { fromMinor } from "@/lib/money/currency";
import { dayNumber, localDay } from "@/lib/money/summary";

/** Quote a CSV cell. Text starting with = + - @ is prefixed with ' so spreadsheets never run it as a formula. */
function cell(v: string | number): string {
  const text = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${text.replace(/"/g, '""')}"`;
}

/** Every expense as CSV: one row each, with a share column per member in the base currency. */
export function expensesCsv(state: TripState): string {
  const { trip, members, expenses } = state;
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const header = [
    "Date",
    "Day",
    "Title",
    "Category",
    "Paid by",
    "Amount",
    "Currency",
    "FX rate",
    `Amount (${trip.currency})`,
    "Split",
    "Fixed",
    ...members.map((m) => `${m.name} share`),
  ];
  const rows = expenses.map((e) => {
    const day = localDay(e.occurredAt, trip.timezone);
    return [
      day,
      dayNumber(day, trip.startDate),
      e.title,
      e.category,
      nameOf.get(e.paidBy) ?? "",
      fromMinor(e.amount, e.currency),
      e.currency,
      e.fxRate,
      fromMinor(e.baseAmount, trip.currency),
      e.splitType,
      e.isFixed ? "yes" : "no",
      ...members.map((m) => fromMinor(e.splits.find((s) => s.memberId === m.id)?.share ?? 0, trip.currency)),
    ];
  });
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
}

/** Save text as a file through a temporary object URL. */
export function downloadText(filename: string, text: string, type = "text/csv") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
