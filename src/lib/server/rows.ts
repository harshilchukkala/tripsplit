import type { Activity, Category, Expense, Leg, Member, Payment, Role, SplitType, Stop, TravelMode, Trip } from "../types";

/*
 * Raw database row shapes (snake_case, as `pg` returns them with the type parsers in db.ts:
 * TIMESTAMPTZ -> Date, DATE -> "YYYY-MM-DD", BIGINT/NUMERIC -> number) and their mappers to the
 * API types in ../types.
 */

type Timestamp = Date | string;

export interface TripRow {
  id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  currency: string;
  timezone: string;
  join_code: string;
  status: Trip["status"];
  closed_at: Timestamp | null;
  budget: number | null;
  is_demo: boolean;
  rev: number;
  created_at: Timestamp;
}

export interface MemberRow {
  id: string;
  trip_id: string;
  name: string;
  role: Role;
  claimed: boolean;
  joined_at: Timestamp;
  left_at: Timestamp | null;
  color: string;
  version: number;
}

export interface StopRow {
  id: string;
  name: string;
  position: number;
  lat: number | null;
  lng: number | null;
  arrive_at: Timestamp | null;
  depart_at: Timestamp | null;
  stay_minutes: number | null;
  notes: string;
  version: number;
}

export interface LegRow {
  from_stop_id: string;
  to_stop_id: string;
  mode: TravelMode;
  notes: string;
}

export interface ExpenseRow {
  id: string;
  title: string;
  amount: number;
  currency: string;
  fx_rate: number;
  base_amount: number;
  category: Category;
  occurred_at: Timestamp;
  paid_by: string;
  split_type: SplitType;
  is_fixed: boolean;
  stop_id: string | null;
  notes: string;
  created_by: string | null;
  version: number;
  created_at: Timestamp;
  /** Aggregated by the query in join order (see loadExpenses). */
  splits: Expense["splits"];
}

export interface PaymentRow {
  id: string;
  from_id: string;
  to_id: string;
  amount: number;
  paid_at: Timestamp;
  note: string;
}

export interface ActivityRow {
  id: number;
  member_id: string | null;
  message: string;
  created_at: Timestamp;
}

/** Timestamp column to ISO string. */
const iso = (v: Timestamp): string => new Date(v).toISOString();
/** Nullable timestamp column to ISO string or null. */
const isoOrNull = (v: Timestamp | null): string | null => (v ? iso(v) : null);

/** Maps a `trips` row to the API `Trip`. */
export const mapTrip = (r: TripRow): Trip => ({
  id: r.id,
  name: r.name,
  description: r.description,
  startDate: r.start_date,
  endDate: r.end_date,
  currency: r.currency,
  timezone: r.timezone,
  joinCode: r.join_code,
  status: r.status,
  closedAt: isoOrNull(r.closed_at),
  budget: r.budget,
  rev: r.rev,
  createdAt: iso(r.created_at),
  isDemo: r.is_demo,
});

/** Maps a `members` row to the API `Member` (never exposes the token hash). */
export const mapMember = (r: MemberRow): Member => ({
  id: r.id,
  name: r.name,
  role: r.role,
  claimed: r.claimed,
  joinedAt: iso(r.joined_at),
  leftAt: isoOrNull(r.left_at),
  color: r.color,
  version: r.version,
});

/** Maps a `stops` row to the API `Stop`. */
export const mapStop = (r: StopRow): Stop => ({
  id: r.id,
  name: r.name,
  position: r.position,
  lat: r.lat,
  lng: r.lng,
  arriveAt: isoOrNull(r.arrive_at),
  departAt: isoOrNull(r.depart_at),
  stayMinutes: r.stay_minutes,
  notes: r.notes,
  version: r.version,
});

/** Maps a `legs` row to the API `Leg`. */
export const mapLeg = (r: LegRow): Leg => ({ fromStopId: r.from_stop_id, toStopId: r.to_stop_id, mode: r.mode, notes: r.notes });

/** Maps an `expenses` row (with aggregated splits) to the API `Expense`. */
export const mapExpense = (r: ExpenseRow): Expense => ({
  id: r.id,
  title: r.title,
  amount: r.amount,
  currency: r.currency,
  fxRate: r.fx_rate,
  baseAmount: r.base_amount,
  category: r.category,
  occurredAt: iso(r.occurred_at),
  paidBy: r.paid_by,
  splitType: r.split_type,
  isFixed: r.is_fixed,
  stopId: r.stop_id,
  notes: r.notes,
  splits: r.splits,
  createdBy: r.created_by,
  version: r.version,
  createdAt: iso(r.created_at),
});

/** Maps a `payments` row to the API `Payment`. */
export const mapPayment = (r: PaymentRow): Payment => ({
  id: r.id,
  fromId: r.from_id,
  toId: r.to_id,
  amount: r.amount,
  paidAt: iso(r.paid_at),
  note: r.note,
});

/** Maps an `activity` row to the API `Activity`. */
export const mapActivity = (r: ActivityRow): Activity => ({
  id: r.id,
  memberId: r.member_id,
  message: r.message,
  createdAt: iso(r.created_at),
});
