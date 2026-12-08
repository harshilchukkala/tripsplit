import { describe, expect, it } from "vitest";
import { guessCategory } from "@/lib/categorize";

describe("guessCategory", () => {
  it.each([
    ["Dinner at Tapri", "food"],
    ["Jaipur hotel booking (2 nights)", "stay"],
    ["Train tickets Delhi to Jaipur", "transport"],
    ["Cab Jaipur to Ajmer", "transport"],
    ["Camel safari at sunset", "activities"],
    ["Lake Pichola boat ride", "activities"],
    ["Bandhani dupattas at Hathi Pol", "shopping"],
  ])("%s -> %s", (title, category) => {
    expect(guessCategory(title)).toBe(category);
  });

  it("matches whole words only, so place names do not trigger a category", () => {
    // "Pichola" contains "ola" and "Carnival" contains "car": neither is a cab or a car.
    expect(guessCategory("Pichola")).toBeNull();
    expect(guessCategory("Carnival")).toBeNull();
  });

  it("returns null when nothing matches", () => {
    expect(guessCategory("Misc")).toBeNull();
    expect(guessCategory("")).toBeNull();
  });
});
