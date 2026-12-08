"use client";

import { createContext, useContext } from "react";
import type { Category, Member, TravelMode, TripState } from "@/lib/types";
import { formatMoney } from "@/lib/money/currency";
import { Bed, Utensils, Car, Ticket, ShoppingBag, CircleEllipsis, Bus, TrainFront, Plane, Bike, Footprints, Ship, TramFront, type LucideIcon } from "lucide-react";

export interface TripCtxValue {
  state: TripState;
  me: Member;
  isAdmin: boolean;
  closed: boolean;
  member: (id: string) => Member | undefined;
  money: (minor: number, opts?: { sign?: boolean; compact?: boolean }) => string;
  mutate: <T>(path: string, method: string, body?: unknown) => Promise<T>;
  openExpense: (id?: string | null, preset?: { stopId?: string; isFixed?: boolean }) => void;
  goTab: (t: TabKey) => void;
}

export type TabKey = "overview" | "route" | "expenses" | "balances" | "people" | "summary";

export const TripCtx = createContext<TripCtxValue | null>(null);
export function useTripCtx() {
  const v = useContext(TripCtx);
  if (!v) throw new Error("TripCtx missing");
  return v;
}

export const makeMoney = (currency: string) => (minor: number, opts?: { sign?: boolean; compact?: boolean }) => formatMoney(minor, currency, opts);

export const CATEGORY_META: Record<Category, { label: string; icon: LucideIcon; color: string; bg: string }> = {
  stay: { label: "Stay", icon: Bed, color: "#257de0", bg: "#e8f1fc" },
  food: { label: "Food", icon: Utensils, color: "#f47230", bg: "#fef0e8" },
  transport: { label: "Transport", icon: Car, color: "#00b894", bg: "#e5f8f4" },
  activities: { label: "Activities", icon: Ticket, color: "#f2a600", bg: "#fef6e3" },
  shopping: { label: "Shopping", icon: ShoppingBag, color: "#ee7fac", bg: "#fdf0f5" },
  other: { label: "Other", icon: CircleEllipsis, color: "#008a17", bg: "#e5f4e8" },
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
export function guessCategory(title: string): Category | null {
  for (const [c, re] of KEYWORDS) if (re.test(title)) return c;
  return null;
}
