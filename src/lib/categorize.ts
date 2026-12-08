import type { Category } from "./types";

/** Builds a case-insensitive whole-word matcher that also accepts a plural "s" ("ticket" matches "tickets"). */
const words = (...list: string[]) => new RegExp(`\\b(?:${list.join("|")})s?\\b`, "i");

/** Title keywords per category, checked in order; the first match wins. */
const KEYWORDS: [Category, RegExp][] = [
  ["stay", words("hotel", "hostel", "stay", "room", "airbnb", "resort", "camp", "homestay", "booking", "lodge")],
  [
    "food",
    words(
      "food",
      "dinner",
      "lunch",
      "breakfast",
      "snack",
      "cafe",
      "coffee",
      "tea",
      "chai",
      "restaurant",
      "drink",
      "beer",
      "meal",
      "dhaba",
      "thali",
      "pizza",
      "biryani",
      "ice cream",
    ),
  ],
  [
    "transport",
    words(
      "cab",
      "taxi",
      "uber",
      "ola",
      "bus",
      "train",
      "flight",
      "fuel",
      "petrol",
      "diesel",
      "toll",
      "parking",
      "auto",
      "scooter",
      "bike",
      "rental",
      "metro",
      "ferry",
      "car",
    ),
  ],
  [
    "activities",
    words(
      "ticket",
      "entry",
      "tour",
      "guide",
      "safari",
      "museum",
      "fort",
      "boat",
      "ride",
      "park",
      "show",
      "trek",
      "activity",
      "activities",
      "rafting",
      "paragliding",
    ),
  ],
  ["shopping", words("shop", "shopping", "souvenir", "market", "clothes", "gift", "dupatta", "bazaar", "mall")],
];

/** Best-guess category from an expense title ("Dinner at Tapri" -> food), or null when nothing matches. */
export function guessCategory(title: string): Category | null {
  for (const [category, pattern] of KEYWORDS) if (pattern.test(title)) return category;
  return null;
}
