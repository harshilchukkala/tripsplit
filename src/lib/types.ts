/** Shared domain types used by the API, the server and the UI. Money is always integer minor units. */

export type Role = "admin" | "member";
export type SplitType = "equal" | "exact" | "shares" | "percent";
export type TravelMode = "car" | "bus" | "train" | "flight" | "bike" | "walk" | "ferry" | "metro";
export type Category = "stay" | "food" | "transport" | "activities" | "shopping" | "other";

export const CATEGORIES: Category[] = ["stay", "food", "transport", "activities", "shopping", "other"];
export const TRAVEL_MODES: TravelMode[] = ["car", "bus", "train", "flight", "bike", "walk", "ferry", "metro"];
export const SPLIT_TYPES: SplitType[] = ["equal", "exact", "shares", "percent"];

/** A trip; `rev` increments on every change so clients can poll cheaply. */
export interface Trip {
  id: string;
  name: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  currency: string;
  timezone: string;
  joinCode: string;
  status: "active" | "closed";
  closedAt: string | null;
  budget: number | null; // minor units, base currency
  rev: number;
  createdAt: string;
  isDemo: boolean;
}

/** A person on a trip. Active for expenses while joinedAt <= t < leftAt. */
export interface Member {
  id: string;
  name: string;
  role: Role;
  claimed: boolean;
  joinedAt: string; // ISO
  leftAt: string | null;
  color: string;
  version: number;
}

/** A stop on the route, ordered by `position`. */
export interface Stop {
  id: string;
  name: string;
  position: number;
  lat: number | null;
  lng: number | null;
  arriveAt: string | null;
  departAt: string | null;
  stayMinutes: number | null;
  notes: string;
  version: number;
}

/** Travel mode between two consecutive stops. */
export interface Leg {
  fromStopId: string;
  toStopId: string;
  mode: TravelMode;
  notes: string;
}

/** One participant's part of an expense. */
export interface Split {
  memberId: string;
  weight: number; // input value: 1 for equal, minor units for exact, share count, percent
  share: number; // computed, base currency minor units
}

/** A shared expense with its computed splits. */
export interface Expense {
  id: string;
  title: string;
  amount: number; // minor units of `currency`
  currency: string;
  fxRate: number; // 1 unit of currency = fxRate units of base
  baseAmount: number; // minor units of trip currency
  category: Category;
  occurredAt: string;
  paidBy: string;
  splitType: SplitType;
  isFixed: boolean;
  stopId: string | null;
  notes: string;
  splits: Split[];
  createdBy: string | null;
  version: number;
  createdAt: string;
}

/** A settle-up payment between two members. */
export interface Payment {
  id: string;
  fromId: string;
  toId: string;
  amount: number; // base minor units
  paidAt: string;
  note: string;
}

/** One line of the trip activity feed. */
export interface Activity {
  id: number;
  memberId: string | null;
  message: string;
  createdAt: string;
}

/** Everything the trip screen needs, as returned by GET /api/trips/[id]. */
export interface TripState {
  trip: Trip;
  members: Member[];
  stops: Stop[];
  legs: Leg[];
  expenses: Expense[];
  payments: Payment[];
  activity: Activity[];
  me: Member | null;
}
