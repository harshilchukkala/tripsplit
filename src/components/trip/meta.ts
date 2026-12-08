/**
 * Presentation metadata shared by the trip screens: category and travel-mode labels and icons,
 * balance wording and the money formatter. No React state here.
 */

import {
  Bed,
  Bike,
  Bus,
  Car,
  CircleEllipsis,
  Footprints,
  Plane,
  Ship,
  ShoppingBag,
  Ticket,
  TrainFront,
  TramFront,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { Category, TravelMode } from "@/lib/types";
import { formatMoney } from "@/lib/money/currency";

/** Money formatter bound to the trip's base currency. */
export const makeMoney = (currency: string) => (minor: number, opts?: { sign?: boolean; compact?: boolean }) =>
  formatMoney(minor, currency, opts);

export type NetTone = "owe" | "owed" | "square";

/** Text colour for a balance direction. Always pair it with words, never colour alone. */
export const NET_TEXT: Record<NetTone, string> = { owe: "text-owe", owed: "text-owed", square: "text-muted" };

/**
 * A net balance in plain words: "you owe ₹1,240.50", "you are owed ₹860" or "square".
 * `net` > 0 means the person is owed money.
 */
export function describeNet(net: number, format: (minor: number) => string): { tone: NetTone; text: string } {
  const tone = netTone(net);
  const text = { owe: `you owe ${format(-net)}`, owed: `you are owed ${format(net)}`, square: "square" }[tone];
  return { tone, text };
}

/** Which way a net balance points: owed money (> 0), owes money (< 0) or square. */
export const netTone = (net: number): NetTone => (net > 0 ? "owed" : net < 0 ? "owe" : "square");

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
