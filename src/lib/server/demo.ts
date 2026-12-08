import { computeShares } from "../money/split";
import { addDays, todayIn, zonedTime } from "../time";
import type { Category, Role, SplitType, TravelMode } from "../types";
import { tx } from "./db";
import { insertSplits, type SplitRow } from "./expenses";
import { colorFor, hashToken, newId, newJoinCode, newToken } from "./ids";
import { STOP_POSITION_GAP } from "./stops";

const TZ = "Asia/Kolkata";
const CURRENCY = "INR";
const TRIP_DAYS = 6;
/** Budget in minor units (Rs 50,000). */
const BUDGET = 5_000_000;
/** Members created in the same instant get 1 s apart so join order is stable. */
const CREATED_AT_STAGGER_MS = 1000;

interface DemoPerson {
  key: string;
  name: string;
  role: Role;
  /** Day (1-based) and local time they joined. */
  joined: [number, string];
}

interface DemoStop {
  key: string;
  name: string;
  lat: number;
  lng: number;
  arrive: [number, string] | null;
  depart: [number, string];
  notes: string;
}

interface DemoExpense {
  title: string;
  amount: number;
  category: Category;
  at: [number, string];
  paidBy: string;
  participants: string[];
  stop: string;
  splitType?: SplitType;
  weights?: number[];
  fixed?: boolean;
}

const PEOPLE: DemoPerson[] = [
  { key: "aman", name: "Aman", role: "admin", joined: [1, "00:00"] },
  { key: "riya", name: "Riya", role: "member", joined: [1, "00:00"] },
  { key: "karan", name: "Karan", role: "member", joined: [1, "00:00"] },
  { key: "neha", name: "Neha", role: "member", joined: [4, "09:00"] },
];

const STOPS: DemoStop[] = [
  {
    key: "delhi",
    name: "Delhi",
    lat: 28.6139,
    lng: 77.209,
    arrive: null,
    depart: [1, "06:00"],
    notes: "Meet at New Delhi station, platform 1",
  },
  { key: "jaipur", name: "Jaipur", lat: 26.9124, lng: 75.7873, arrive: [1, "10:30"], depart: [3, "09:00"], notes: "Hotel near Hawa Mahal" },
  {
    key: "ajmer",
    name: "Ajmer",
    lat: 26.4499,
    lng: 74.6399,
    arrive: [3, "11:30"],
    depart: [3, "16:00"],
    notes: "Added on Day 3 for the Dargah visit",
  },
  { key: "pushkar", name: "Pushkar", lat: 26.4897, lng: 74.5511, arrive: [3, "16:45"], depart: [4, "21:00"], notes: "Neha joins here" },
  { key: "udaipur", name: "Udaipur", lat: 24.5854, lng: 73.7125, arrive: [5, "06:00"], depart: [6, "18:00"], notes: "Lake-view hotel" },
];

const LEGS: [string, string, TravelMode][] = [
  ["delhi", "jaipur", "train"],
  ["jaipur", "ajmer", "car"],
  ["ajmer", "pushkar", "car"],
  ["pushkar", "udaipur", "bus"],
  ["jaipur", "pushkar", "car"],
];

const FIRST_THREE = ["aman", "riya", "karan"];
const ALL_FOUR = [...FIRST_THREE, "neha"];

const EXPENSES: DemoExpense[] = [
  {
    title: "Train tickets Delhi to Jaipur",
    amount: 225000,
    category: "transport",
    at: [1, "05:45"],
    paidBy: "aman",
    participants: FIRST_THREE,
    fixed: true,
    stop: "delhi",
  },
  {
    title: "Jaipur hotel booking (2 nights)",
    amount: 900000,
    category: "stay",
    at: [1, "12:00"],
    paidBy: "aman",
    participants: FIRST_THREE,
    fixed: true,
    stop: "jaipur",
  },
  {
    title: "Amber Fort tickets and guide",
    amount: 180000,
    category: "activities",
    at: [2, "10:00"],
    paidBy: "karan",
    participants: FIRST_THREE,
    stop: "jaipur",
  },
  {
    title: "Dinner at Chokhi Dhani",
    amount: 240000,
    category: "food",
    at: [2, "20:30"],
    paidBy: "riya",
    participants: FIRST_THREE,
    stop: "jaipur",
  },
  {
    title: "Cab Jaipur to Ajmer to Pushkar",
    amount: 350000,
    category: "transport",
    at: [3, "09:00"],
    paidBy: "karan",
    participants: FIRST_THREE,
    stop: "ajmer",
  },
  {
    title: "Lunch near the Dargah",
    amount: 100000,
    category: "food",
    at: [3, "13:00"],
    paidBy: "riya",
    participants: FIRST_THREE,
    stop: "ajmer",
  },
  {
    title: "Scooter rental",
    amount: 120000,
    category: "transport",
    at: [4, "11:00"],
    paidBy: "karan",
    participants: ALL_FOUR,
    stop: "pushkar",
  },
  {
    title: "Camel safari at sunset",
    amount: 200000,
    category: "activities",
    at: [4, "17:00"],
    paidBy: "neha",
    participants: ALL_FOUR,
    stop: "pushkar",
  },
  {
    title: "Sleeper bus to Udaipur",
    amount: 260000,
    category: "transport",
    at: [4, "20:45"],
    paidBy: "aman",
    participants: ALL_FOUR,
    fixed: true,
    stop: "pushkar",
  },
  {
    title: "Udaipur lake-view hotel",
    amount: 720000,
    category: "stay",
    at: [5, "07:00"],
    paidBy: "neha",
    participants: ALL_FOUR,
    fixed: true,
    stop: "udaipur",
  },
  {
    title: "Lake Pichola boat ride",
    amount: 160000,
    category: "activities",
    at: [5, "17:30"],
    paidBy: "riya",
    participants: ALL_FOUR,
    stop: "udaipur",
  },
  {
    title: "Bandhani dupattas at Hathi Pol",
    amount: 150000,
    category: "shopping",
    at: [5, "19:30"],
    paidBy: "riya",
    participants: ["riya", "neha"],
    splitType: "exact",
    weights: [100000, 50000],
    stop: "udaipur",
  },
];

const FEED: [string, [number, string], string][] = [
  ["aman", [1, "05:00"], 'created the trip "Rajasthan Trip"'],
  ["aman", [1, "05:05"], "set Delhi to Jaipur as train"],
  ["riya", [1, "05:20"], "joined from the invite link"],
  ["karan", [1, "05:25"], "joined from the invite link"],
  ["aman", [3, "08:30"], "added stop Ajmer between Jaipur and Pushkar"],
  ["neha", [4, "09:00"], "joined the trip"],
  ["riya", [5, "19:35"], 'added "Bandhani dupattas at Hathi Pol" paid by Riya'],
];

/** Raw token handed to the demo visitor for each sample person (identity switcher). */
export interface DemoMemberToken {
  memberId: string;
  name: string;
  token: string;
  role: Role;
}

/**
 * Creates a fresh private copy of the sample "Rajasthan Trip" from the problem statement, so
 * visitors never collide. Day 6 (the last day) is today, ready to be closed. Each table is seeded
 * with one batched insert.
 */
export async function createDemoTrip(): Promise<{ tripId: string; members: DemoMemberToken[] }> {
  const start = addDays(todayIn(TZ), 1 - TRIP_DAYS);
  const at = ([day, time]: [number, string]) => zonedTime(addDays(start, day - 1), time, TZ);
  const tripId = newId("t_");
  const memberIds = new Map(PEOPLE.map((p) => [p.key, newId("m_")]));
  const stopIds = new Map(STOPS.map((s) => [s.key, newId("s_")]));
  const member = (key: string) => memberIds.get(key) ?? "";
  const stop = (key: string) => stopIds.get(key) ?? "";
  const tokens: DemoMemberToken[] = PEOPLE.map((p) => ({ memberId: member(p.key), name: p.name, token: newToken(), role: p.role }));

  const expenses = EXPENSES.map((e) => ({ ...e, id: newId("e_"), when: at(e.at), type: e.splitType ?? "equal" }));
  const splits: SplitRow[] = expenses.flatMap((e) =>
    computeShares(
      e.type,
      e.amount,
      e.amount,
      e.participants.map((k, i) => ({ memberId: member(k), weight: e.weights?.[i] ?? 1 })),
    ).map((s) => ({ expenseId: e.id, ...s })),
  );

  return tx(async (c) => {
    await c.query(
      `INSERT INTO trips (id, name, description, start_date, end_date, currency, timezone, join_code, budget, is_demo, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10)`,
      [
        tripId,
        "Rajasthan Trip",
        "Forts, lakes and desert with the college gang.",
        start,
        addDays(start, TRIP_DAYS - 1),
        CURRENCY,
        TZ,
        newJoinCode(),
        BUDGET,
        at([1, "06:00"]),
      ],
    );
    await c.query(
      `INSERT INTO members (id, trip_id, name, role, token_hash, claimed, joined_at, color, created_at)
       SELECT id, $1, name, role, token_hash, TRUE, joined_at, color, created_at
       FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::text[], $8::timestamptz[])
         AS x(id, name, role, token_hash, joined_at, color, created_at)`,
      [
        tripId,
        tokens.map((t) => t.memberId),
        PEOPLE.map((p) => p.name),
        PEOPLE.map((p) => p.role),
        tokens.map((t) => hashToken(t.token)),
        PEOPLE.map((p) => at(p.joined)),
        PEOPLE.map((_, i) => colorFor(i)),
        PEOPLE.map((p, i) => new Date(Date.parse(at(p.joined)) + i * CREATED_AT_STAGGER_MS).toISOString()),
      ],
    );
    await c.query(
      `INSERT INTO stops (id, trip_id, name, position, lat, lng, arrive_at, depart_at, stay_minutes, notes)
       SELECT id, $1, name, position, lat, lng, arrive_at, depart_at,
              (EXTRACT(EPOCH FROM depart_at - arrive_at) / 60)::int, notes
       FROM unnest($2::text[], $3::text[], $4::float8[], $5::float8[], $6::float8[], $7::timestamptz[], $8::timestamptz[], $9::text[])
         AS x(id, name, position, lat, lng, arrive_at, depart_at, notes)`,
      [
        tripId,
        STOPS.map((s) => stop(s.key)),
        STOPS.map((s) => s.name),
        STOPS.map((_, i) => (i + 1) * STOP_POSITION_GAP),
        STOPS.map((s) => s.lat),
        STOPS.map((s) => s.lng),
        STOPS.map((s) => (s.arrive ? at(s.arrive) : null)),
        STOPS.map((s) => at(s.depart)),
        STOPS.map((s) => s.notes),
      ],
    );
    await c.query(
      "INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode) SELECT $1, f, t, m FROM unnest($2::text[], $3::text[], $4::text[]) AS x(f, t, m)",
      [tripId, LEGS.map(([a]) => stop(a)), LEGS.map(([, b]) => stop(b)), LEGS.map(([, , mode]) => mode)],
    );
    await c.query(
      `INSERT INTO expenses (id, trip_id, title, amount, currency, fx_rate, base_amount, category, occurred_at, paid_by, split_type, is_fixed, stop_id, created_by, created_at)
       SELECT id, $1, title, amount, $2, 1, amount, category, occurred_at, paid_by, split_type, is_fixed, stop_id, paid_by, occurred_at
       FROM unnest($3::text[], $4::text[], $5::bigint[], $6::text[], $7::timestamptz[], $8::text[], $9::text[], $10::bool[], $11::text[])
         AS x(id, title, amount, category, occurred_at, paid_by, split_type, is_fixed, stop_id)`,
      [
        tripId,
        CURRENCY,
        expenses.map((e) => e.id),
        expenses.map((e) => e.title),
        expenses.map((e) => e.amount),
        expenses.map((e) => e.category),
        expenses.map((e) => e.when),
        expenses.map((e) => member(e.paidBy)),
        expenses.map((e) => e.type),
        expenses.map((e) => !!e.fixed),
        expenses.map((e) => stop(e.stop)),
      ],
    );
    await insertSplits(c, splits);
    await c.query(
      "INSERT INTO activity (trip_id, member_id, message, created_at) SELECT $1, m, msg, t FROM unnest($2::text[], $3::text[], $4::timestamptz[]) AS x(m, msg, t)",
      [tripId, FEED.map(([k]) => member(k)), FEED.map(([, , msg]) => msg), FEED.map(([, when]) => at(when))],
    );
    return { tripId, members: tokens };
  });
}
