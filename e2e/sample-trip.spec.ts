import { expect, test } from "@playwright/test";
import { openSampleTrip, openTab } from "./helpers";

test.describe("sample trip", () => {
  test("add an expense and see it with a live per-person preview", async ({ page }) => {
    await openSampleTrip(page);
    await page.getByRole("button", { name: "Add expense" }).last().click();
    const sheet = page.getByRole("dialog", { name: "Add expense" });
    await sheet.getByLabel("Amount").fill("1000");
    await sheet.getByLabel("Description").fill("Kachori breakfast");
    await expect(sheet.getByText("Split between 4 people.")).toBeVisible();
    await expect(sheet.getByText("₹250", { exact: true })).toHaveCount(4);
    await sheet.getByRole("button", { name: "Add expense" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Added Kachori breakfast." })).toBeVisible();
    await expect(page.getByRole("button", { name: /Kachori breakfast/ })).toBeVisible();
  });

  test("settle up with the fewest payments and keep a history", async ({ page }) => {
    await openSampleTrip(page);
    await openTab(page, "Balances");
    await expect(page.getByText(/payments? settle everything/)).toBeVisible();
    const before = await page.getByRole("button", { name: "Mark as settled" }).count();
    await page.getByRole("button", { name: "Mark as settled" }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "Recorded:" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark as settled" })).toHaveCount(before - 1);
    await expect(page.getByText("No payments recorded yet.")).toHaveCount(0);
  });

  test("the admin closes the trip and everything becomes read-only", async ({ page }) => {
    await openSampleTrip(page);
    await openTab(page, "Summary");
    await expect(page.getByText(/spending by category/i)).toBeVisible();
    await page.getByRole("button", { name: "Close trip" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Close the trip?" });
    await confirm.getByRole("button", { name: "Close trip" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Trip closed" })).toBeVisible();
    await openTab(page, "Overview");
    await expect(page.getByText("This trip is closed.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add expense" })).toHaveCount(0);
  });

  test("unknown pages show a helpful not-found page", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});
