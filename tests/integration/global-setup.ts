import { Client } from "pg";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    /** True when the test database is reachable; the integration suite skips itself otherwise. */
    dbReady: boolean;
  }
}

/** Without a database the suite is skipped, unless REQUIRE_TEST_DB is set (CI), where that is an error. */
function unavailable(project: TestProject, reason: unknown): void {
  if (process.env.REQUIRE_TEST_DB) throw new Error(`Test database unreachable: ${String(reason)}`);
  project.provide("dbReady", false);
}

/**
 * Creates the `tripsplit_test` database if it is missing and clears old test data.
 * Never connects to the app's own database: the target name must end in `_test`.
 */
export default async function setup(project: TestProject) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL should be set by vitest.config.mts");
  const target = new URL(url);
  const dbName = target.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(dbName)) throw new Error(`Refusing to run integration tests against "${dbName}" (name must end in _test)`);

  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString(), connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (!exists.rowCount) await client.query(`CREATE DATABASE "${dbName}"`);
  } catch (e) {
    unavailable(project, e);
    return;
  } finally {
    await client.end().catch(() => {});
  }

  const testDb = new Client({ connectionString: url, connectionTimeoutMillis: 3000 });
  try {
    await testDb.connect();
    // Start from a clean slate when the schema already exists; the app migrates on first request.
    await testDb.query("DO $$ BEGIN IF to_regclass('public.trips') IS NOT NULL THEN TRUNCATE trips CASCADE; END IF; END $$");
    project.provide("dbReady", true);
  } catch (e) {
    unavailable(project, e);
  } finally {
    await testDb.end().catch(() => {});
  }
}
