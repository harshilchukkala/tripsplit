import { Pool, types, type PoolClient } from "pg";
import { HttpError } from "./errors";
import { SCHEMA_SQL } from "./schema";

export { HttpError } from "./errors";

/** Postgres type OIDs whose default parsing we override. */
const PG_INT8 = 20;
const PG_NUMERIC = 1700;
const PG_DATE = 1082;

types.setTypeParser(PG_INT8, (v) => parseInt(v, 10)); // money is stored as BIGINT minor units, always < 2^53
types.setTypeParser(PG_NUMERIC, (v) => parseFloat(v));
types.setTypeParser(PG_DATE, (v) => v); // keep DATE as YYYY-MM-DD, no time zone shift

/**
 * Pool sizing for serverless (Vercel functions + Neon pooled URL): each function instance keeps
 * only a few connections, drops idle ones quickly and lets the process exit when idle. PgBouncer
 * on the Neon side does the real pooling.
 */
const DEFAULT_POOL_MAX = 5;
const IDLE_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 10_000;
const QUERY_TIMEOUT_MS = 15_000;

/** Arbitrary constant key for the transaction-scoped advisory lock that serialises migrations. */
const MIGRATION_LOCK_KEY = 424242;

/** Survives Next.js hot reloads in development so we do not leak pools. */
const globalState = globalThis as unknown as { __tsPool?: Pool; __tsMigrated?: Promise<void> };

/** Query surface shared by a Pool and a checked-out client. */
export type Db = Pick<PoolClient, "query">;

function isLocal(url: string): boolean {
  return /localhost|127\.0\.0\.1/.test(url) || /sslmode=disable/.test(url);
}

function pool(): Pool {
  if (!globalState.__tsPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new HttpError(503, "The server database is not configured");
    globalState.__tsPool = new Pool({
      connectionString: url,
      ssl: isLocal(url) ? undefined : { rejectUnauthorized: false },
      max: Number(process.env.PG_POOL_MAX) || DEFAULT_POOL_MAX,
      idleTimeoutMillis: IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      query_timeout: QUERY_TIMEOUT_MS,
      allowExitOnIdle: true,
    });
  }
  return globalState.__tsPool;
}

/** Bump when SCHEMA_SQL changes, so running databases re-apply it exactly once. */
export const SCHEMA_VERSION = 2;

/** True when the database already carries the current schema version (cheap, lock-free read). */
async function schemaIsCurrent(c: PoolClient): Promise<boolean> {
  const exists = await c.query<{ ok: boolean }>("SELECT to_regclass('public.schema_meta') IS NOT NULL AS ok");
  if (!exists.rows[0]?.ok) return false;
  const r = await c.query<{ version: number }>("SELECT version FROM schema_meta WHERE id = 1");
  return r.rows[0]?.version === SCHEMA_VERSION;
}

/**
 * Applies the idempotent schema once per process, and only when the stored schema version is
 * behind. Skipping the DDL on an up-to-date database avoids taking table locks on every cold
 * start (which could deadlock with live traffic). Uses a transaction-scoped advisory lock so it
 * also works behind a transaction-mode pooler (PgBouncer), where session locks are unreliable.
 */
function migrate(): Promise<void> {
  if (!globalState.__tsMigrated) {
    globalState.__tsMigrated = (async () => {
      const c = await pool().connect();
      try {
        if (await schemaIsCurrent(c)) return;
        await c.query("BEGIN");
        await c.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);
        if (!(await schemaIsCurrent(c))) {
          await c.query(SCHEMA_SQL);
          await c.query(
            "INSERT INTO schema_meta (id, version) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version",
            [SCHEMA_VERSION],
          );
        }
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    })().catch((e) => {
      globalState.__tsMigrated = undefined; // retry on the next request
      throw e;
    });
  }
  return globalState.__tsMigrated;
}

/** The migrated connection pool, for single read-only queries. */
export async function db(): Promise<Pool> {
  await migrate();
  return pool();
}

/** Runs `fn` inside one transaction: everything commits together or nothing does. */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await migrate();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
