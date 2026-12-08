import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: a production build against a real Postgres database, driven in Chromium on a
 * phone-sized and a desktop viewport. The database defaults to the integration test database.
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/tripsplit_test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: { DATABASE_URL, RATE_LIMIT: "off", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
