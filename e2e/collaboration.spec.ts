import { expect, test } from "@playwright/test";
import { openTab } from "./helpers";

test("a late joiner sees shared changes live and is not charged for earlier expenses", async ({ browser }) => {
  const aman = await (await browser.newContext()).newPage();
  const neha = await (await browser.newContext()).newPage();
  const today = new Date().toISOString().slice(0, 10);

  // Aman creates the trip and an expense before anyone else joins.
  await aman.goto("/new");
  await aman.getByLabel("Trip name").fill("Goa weekend");
  await aman.getByLabel("Your name").fill("Aman");
  await aman.getByLabel("Starting from").fill("Mumbai");
  await aman.getByLabel("Ending at").fill("Panaji");
  await aman.getByLabel("Start date").fill(today);
  await aman.getByLabel("End date").fill(today);
  await aman.getByRole("button", { name: "Create trip" }).click();
  await aman.waitForURL(/\/trip\/t_/);
  const invite = aman.getByRole("dialog", { name: "Invite people" });
  const code = (await invite.getByText(/^[A-Z0-9]{6}$/).textContent())!.trim();
  await invite.getByRole("button", { name: "Close" }).click();

  await aman.getByRole("button", { name: "Add expense" }).last().click();
  let sheet = aman.getByRole("dialog", { name: "Add expense" });
  await sheet.getByLabel("Amount").fill("600");
  await sheet.getByLabel("Description").fill("Fuel");
  await sheet.getByRole("button", { name: "Add expense" }).click();
  await expect(aman.getByRole("button", { name: /Fuel/ })).toBeVisible();

  // Neha joins with the code afterwards.
  await neha.goto(`/join/${code}`);
  await neha.getByLabel("Your name").fill("Neha");
  await neha.getByRole("button", { name: "Join trip" }).click();
  await neha.waitForURL(/\/trip\/t_/);
  await expect(neha.getByRole("button", { name: /Fuel/ })).toBeVisible();

  // Aman sees her arrive without reloading.
  await expect(aman.getByText("Neha", { exact: true }).first()).toBeVisible({ timeout: 15_000 });

  // A new expense is split with Neha; the earlier one is not.
  await aman.getByRole("button", { name: "Add expense" }).last().click();
  sheet = aman.getByRole("dialog", { name: "Add expense" });
  await sheet.getByLabel("Amount").fill("400");
  await sheet.getByLabel("Description").fill("Beach shack lunch");
  await expect(sheet.getByText("Split between 2 people.")).toBeVisible();
  await sheet.getByRole("button", { name: "Add expense" }).click();

  // Neha's screen updates within a few seconds, and she owes only half of the lunch.
  await expect(neha.getByRole("button", { name: /Beach shack lunch/ })).toBeVisible({ timeout: 15_000 });
  await openTab(neha, "Balances");
  await expect(neha.getByText("Neha pays Aman").or(neha.getByText("You pay Aman"))).toBeVisible();
  await expect(neha.getByText("₹200").first()).toBeVisible();
});
