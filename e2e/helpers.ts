import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Opens a fresh copy of the sample trip (Aman is the admin) and waits for the overview. */
export async function openSampleTrip(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the sample trip" }).click();
  await page.waitForURL(/\/trip\/t_/);
  await expect(page.getByText("Spent so far")).toBeVisible();
}

/** Switches to a tab with whichever navigation the viewport shows. */
export async function openTab(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Trip sections" }).getByRole("button", { name }).filter({ visible: true }).first().click();
}

/** Fails with the list of WCAG A/AA violations axe-core finds on the current page. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}
