import { test } from "@playwright/test";
import { expectAccessible, openSampleTrip, openTab } from "./helpers";

for (const theme of ["light", "dark"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("tripsplit:theme", t), theme);
    });

    test("home and new trip pages", async ({ page }) => {
      await page.goto("/");
      await expectAccessible(page);
      await page.goto("/new");
      await expectAccessible(page);
    });

    test("every trip tab and the add expense sheet", async ({ page }) => {
      await openSampleTrip(page);
      for (const tab of ["Overview", "Route", "Expenses", "Balances", "People", "Summary"]) {
        await openTab(page, tab);
        await page.waitForTimeout(300);
        await expectAccessible(page);
      }
      await openTab(page, "Overview");
      await page.getByRole("button", { name: "Add expense" }).last().click();
      await expectAccessible(page);
    });
  });
}
