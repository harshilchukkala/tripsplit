"use client";

import { createContext, useContext } from "react";
import type { Member, TripState } from "@/lib/types";
import { makeMoney } from "./meta";

/** Prefill for a new expense opened from a stop ("add expense here") or as a planned booking. */
export type ExpensePreset = { stopId?: string; isFixed?: boolean };

/** Everything a trip screen needs: the shared state, who I am, formatting and actions. */
export interface TripCtxValue {
  state: TripState;
  me: Member;
  isAdmin: boolean;
  closed: boolean;
  member: (id: string) => Member | undefined;
  /** Position of a member in join order; drives their avatar tone. */
  memberIndex: (id: string) => number;
  money: (minor: number, opts?: { sign?: boolean; compact?: boolean }) => string;
  mutate: <T>(path: string, method: string, body?: unknown) => Promise<T>;
  /** Open the expense sheet: an id edits that expense, null adds a new one. */
  openExpense: (id?: string | null, preset?: ExpensePreset) => void;
  goTab: (t: TabKey) => void;
}

export type TabKey = "overview" | "route" | "expenses" | "balances" | "people" | "summary";

export const TripCtx = createContext<TripCtxValue | null>(null);

/** Reads the trip context. Only valid inside TripApp, which provides it. */
export function useTripCtx(): TripCtxValue {
  const value = useContext(TripCtx);
  if (!value) throw new Error("useTripCtx must be used inside <TripApp>");
  return value;
}

/** The actions a trip screen can trigger; supplied by TripApp (or by tests). */
export type TripActions = Pick<TripCtxValue, "mutate" | "openExpense" | "goTab">;

/**
 * Builds the context value for a loaded trip: lookups by member id, role and status flags and a
 * money formatter in the trip's currency. Returns null until the viewer's own membership is known.
 */
export function createTripCtx(state: TripState, actions: TripActions): TripCtxValue | null {
  const me = state.me;
  if (!me) return null;
  const byId = new Map(state.members.map((m) => [m.id, m]));
  const order = new Map(state.members.map((m, i) => [m.id, i]));
  return {
    state,
    me,
    isAdmin: me.role === "admin",
    closed: state.trip.status === "closed",
    member: (id) => byId.get(id),
    memberIndex: (id) => order.get(id) ?? 0,
    money: makeMoney(state.trip.currency),
    ...actions,
  };
}
