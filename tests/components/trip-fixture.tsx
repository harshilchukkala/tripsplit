import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import { ConfirmProvider, ToastProvider } from "@/components/ui";
import { TripCtx, createTripCtx, type TripActions } from "@/components/trip/ctx";
import { computeShares } from "@/lib/money/split";
import { addDays, todayIn } from "@/lib/time";
import type { Category, Expense, Member, TripState } from "@/lib/types";

const DAY_MS = 86_400_000;
const TZ = "Asia/Kolkata";

const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();

function member(id: string, name: string, joinedAt: string, role: Member["role"] = "member"): Member {
  return { id, name, role, claimed: true, joinedAt, leftAt: null, color: "#000000", version: 1 };
}

function expense(
  id: string,
  title: string,
  paidBy: string,
  amount: number,
  occurredAt: string,
  participants: string[],
  category: Category,
  isFixed = false,
): Expense {
  const splits = computeShares(
    "equal",
    amount,
    amount,
    participants.map((memberId) => ({ memberId, weight: 1 })),
  );
  return {
    id,
    title,
    amount,
    currency: "INR",
    fxRate: 1,
    baseAmount: amount,
    category,
    occurredAt,
    paidBy,
    splitType: "equal",
    isFixed,
    stopId: null,
    notes: "",
    splits,
    createdBy: paidBy,
    version: 1,
    createdAt: occurredAt,
  };
}

/**
 * The sample scenario, relative to now: Aman (admin), Riya and Karan start the trip five days ago,
 * Neha joins two days ago. Hotel ₹9,000 (fixed, 3 people), dinner ₹2,400 (3 people), scooter ₹1,200 (4 people).
 * Nets: Aman +₹4,900, Riya -₹1,700, Karan -₹2,900, Neha -₹300.
 */
export function sampleState(overrides: { meId?: string; status?: "active" | "closed" } = {}): TripState {
  const start = iso(5 * DAY_MS);
  const members = [
    member("m_aman0000001", "Aman", start, "admin"),
    member("m_riya0000001", "Riya", start),
    member("m_karan000001", "Karan", start),
    member("m_neha0000001", "Neha", iso(2 * DAY_MS)),
  ];
  const [aman, riya, karan, neha] = members.map((m) => m.id);
  const today = todayIn(TZ);
  return {
    trip: {
      id: "t_sample00001",
      name: "Rajasthan Trip",
      description: "",
      startDate: addDays(today, -5),
      endDate: addDays(today, 1),
      currency: "INR",
      timezone: TZ,
      joinCode: "K7Q2XM",
      status: overrides.status ?? "active",
      closedAt: null,
      budget: 5_000_000,
      rev: 1,
      createdAt: start,
      isDemo: false,
    },
    members,
    stops: [
      {
        id: "s_delhi000001",
        name: "Delhi",
        position: 1024,
        lat: 28.61,
        lng: 77.21,
        arriveAt: null,
        departAt: start,
        stayMinutes: null,
        notes: "",
        version: 1,
      },
      {
        id: "s_jaipur00001",
        name: "Jaipur",
        position: 2048,
        lat: 26.91,
        lng: 75.79,
        arriveAt: iso(4.8 * DAY_MS),
        departAt: iso(3 * DAY_MS),
        stayMinutes: null,
        notes: "",
        version: 1,
      },
      {
        id: "s_pushkar0001",
        name: "Pushkar",
        position: 3072,
        lat: 26.49,
        lng: 74.55,
        arriveAt: iso(2.9 * DAY_MS),
        departAt: null,
        stayMinutes: null,
        notes: "",
        version: 1,
      },
    ],
    legs: [
      { fromStopId: "s_delhi000001", toStopId: "s_jaipur00001", mode: "train", notes: "" },
      { fromStopId: "s_jaipur00001", toStopId: "s_pushkar0001", mode: "car", notes: "" },
    ],
    expenses: [
      expense("e_scooter0001", "Scooter rental", karan, 120_000, iso(1 * DAY_MS), [aman, riya, karan, neha], "transport"),
      expense("e_dinner00001", "Dinner at Tapri", riya, 240_000, iso(4 * DAY_MS), [aman, riya, karan], "food"),
      expense("e_hotel000001", "Jaipur hotel booking", aman, 900_000, iso(4.5 * DAY_MS), [aman, riya, karan], "stay", true),
    ],
    payments: [],
    activity: [],
    me: members.find((m) => m.id === (overrides.meId ?? aman)) ?? null,
  };
}

export type TripHarness = RenderResult & { actions: { [K in keyof TripActions]: ReturnType<typeof vi.fn> } };

/** Renders `ui` inside a TripCtx built from `state`, with spy actions (mutate resolves to {}). */
export function renderWithTrip(ui: ReactElement, state: TripState = sampleState()): TripHarness {
  const actions = { mutate: vi.fn(async () => ({})), openExpense: vi.fn(), goTab: vi.fn() };
  const ctx = createTripCtx(state, actions as unknown as TripActions);
  if (!ctx) throw new Error("fixture state has no `me`");
  const result = render(
    <ToastProvider>
      <ConfirmProvider>
        <TripCtx.Provider value={ctx}>{ui}</TripCtx.Provider>
      </ConfirmProvider>
    </ToastProvider>,
  );
  return Object.assign(result, { actions });
}
