"use client";

import { createContext, useContext } from "react";
import type { Category, Member, TravelMode, TripState } from "@/lib/types";
import { formatMoney } from "@/lib/money/currency";
import { Bed, Utensils, Car, Ticket, ShoppingBag, CircleEllipsis, Bus, TrainFront, Plane, Bike, Footprints, Ship, TramFront, type LucideIcon } from "lucide-react";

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
/** Read the trip context. Only valid inside TripApp. */
export function useTripCtx() {
  const v = useContext(TripCtx);
  if (!v) throw new Error("TripCtx missing");
  return v;
}

/** Money formatter bound to the trip's base currency. */
export const makeMoney = (currency: string) => (minor: number, opts?: { sign?: boolean; compact?: boolean }) => formatMoney(minor, currency, opts);

export type NetTone = "owe" | "owed" | "square";

/** Text colour for a balance direction. Always pair it with words, never colour alone. */
export const NET_TEXT: Record<NetTone, string> = { owe: "text-owe", owed: "text-owed", square: "text-muted" };

/**
 * A net balance in plain words: "you owe ₹1,240.50", "you are owed ₹860" or "square".
 * `net` > 0 means the person is owed money.
 */
export function describeNet(net: number, format: (minor: number) => string): { tone: NetTone; text: string } {
  if (net < 0) return { tone: "owe", text: `you owe ${format(-net)}` };
  if (net > 0) return { tone: "owed", text: `you are owed ${format(net)}` };
  return { tone: "square", text: "square" };
}

/** Category labels, icons and token names. `token` resolves via useTokens for charts; `dot` is a Tailwind class. */
export const CATEGORY_META: Record<Category, { label: string; icon: LucideIcon; token: `cat-${Category}`; dot: string; text: string }> = {
  stay: { label: "Stay", icon: Bed, token: "cat-stay", dot: "bg-cat-stay", text: "text-cat-stay" },
  food: { label: "Food", icon: Utensils, token: "cat-food", dot: "bg-cat-food", text: "text-cat-food" },
  transport: { label: "Transport", icon: Car, token: "cat-transport", dot: "bg-cat-transport", text: "text-cat-transport" },
  activities: { label: "Activities", icon: Ticket, token: "cat-activities", dot: "bg-cat-activities", text: "text-cat-activities" },
  shopping: { label: "Shopping", icon: ShoppingBag, token: "cat-shopping", dot: "bg-cat-shopping", text: "text-cat-shopping" },
  other: { label: "Other", icon: CircleEllipsis, token: "cat-other", dot: "bg-cat-other", text: "text-cat-other" },
};

export const MODE_META: Record<TravelMode, { label: string; icon: LucideIcon }> = {
  car: { label: "Car / cab", icon: Car },
  bus: { label: "Bus", icon: Bus },
  train: { label: "Train", icon: TrainFront },
  flight: { label: "Flight", icon: Plane },
  bike: { label: "Bike / two-wheeler", icon: Bike },
  walk: { label: "Walking", icon: Footprints },
  ferry: { label: "Ferry", icon: Ship },
  metro: { label: "Metro", icon: TramFront },
};

const KEYWORDS: [Category, RegExp][] = [
  ["stay", /hotel|hostel|stay|room|airbnb|resort|camp|homestay|booking|lodge/i],
  ["food", /food|dinner|lunch|breakfast|snack|cafe|coffee|tea|chai|restaurant|drinks|beer|meal|dhaba|thali|pizza|biryani|ice cream/i],
  ["transport", /cab|taxi|uber|ola|bus|train|flight|ticket to|fuel|petrol|diesel|toll|parking|auto|scooter|bike|rental|metro|ferry|car/i],
  ["activities", /ticket|entry|tour|guide|safari|museum|fort|boat|ride|park|show|trek|activity|rafting|paragliding/i],
  ["shopping", /shop|souvenir|market|clothes|gift|dupatta|bazaar|mall/i],
];
/** Best-guess category from an expense title ("Dinner at Tapri" -> food), or null. */
export function guessCategory(title: string): Category | null {
  for (const [c, re] of KEYWORDS) if (re.test(title)) return c;
  return null;
}
