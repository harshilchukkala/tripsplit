import { defineConfig } from "vitest/config";
import path from "node:path";

/** Integration tests use their own database so they can never touch the app's `tripsplit` data. */
const TEST_DATABASE_URL = (process.env.TEST_DATABASE_URL ??= "postgres://postgres:postgres@localhost:54329/tripsplit_test");

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    coverage: {
      provider: "v8",
      // Logic modules: the money engine, server, client hooks and the pure helpers behind the UI.
      include: ["src/lib/**", "src/components/**/*.ts", "src/components/ui/**"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 85, functions: 85, branches: 80, statements: 85 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "components",
          environment: "jsdom",
          include: ["tests/components/**/*.test.{ts,tsx}"],
          setupFiles: ["tests/components/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/global-setup.ts"],
          env: { DATABASE_URL: TEST_DATABASE_URL },
          // One file at a time: the files share one test database, and global setup empties it.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
