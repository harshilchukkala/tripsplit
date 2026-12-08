import { toMinor } from "@/lib/money/currency";
import { addDays } from "@/lib/time";

/** The new-trip form as typed. */
export interface TripFormValues {
  name: string;
  creatorName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  budget: string;
  description: string;
}

export type TripFormErrors = Partial<Record<keyof TripFormValues, string>>;

const DEFAULT_TRIP_DAYS = 3;

/** An empty form for a trip starting `today` and lasting a few days, in Indian rupees. */
export function emptyTripForm(today: string): TripFormValues {
  return {
    name: "",
    creatorName: "",
    origin: "",
    destination: "",
    startDate: today,
    endDate: addDays(today, DEFAULT_TRIP_DAYS),
    currency: "INR",
    budget: "",
    description: "",
  };
}

/** The optional budget in minor units: null when empty, NaN when not a positive amount. */
export function parseBudget(raw: string, currency: string): number | null {
  if (!raw.trim()) return null;
  try {
    const minor = toMinor(raw, currency);
    return minor > 0 ? minor : NaN;
  } catch {
    return NaN;
  }
}

/** Client-side checks that mirror the server schema, so mistakes show next to the field. */
export function validateTripForm(f: TripFormValues): TripFormErrors {
  const errors: TripFormErrors = {};
  if (!f.name.trim()) errors.name = "Give the trip a name.";
  if (!f.creatorName.trim()) errors.creatorName = "This is how the others will see you.";
  if (!f.origin.trim()) errors.origin = "Where does the trip start?";
  if (!f.destination.trim()) errors.destination = "Where does it end?";
  if (!f.startDate) errors.startDate = "Pick a start date.";
  if (!f.endDate || f.endDate < f.startDate) errors.endDate = "The end date must be on or after the start date.";
  if (Number.isNaN(parseBudget(f.budget, f.currency))) errors.budget = "Enter an amount above zero, or leave it empty.";
  return errors;
}
