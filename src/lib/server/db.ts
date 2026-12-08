import { Pool, types, type PoolClient } from "pg";
import { SCHEMA_SQL } from "./schema";

types.setTypeParser(20, (v) => parseInt(v, 10)); // int8
types.setTypeParser(1700, (v) => parseFloat(v)); // numeric
types.setTypeParser(1082, (v) => v); // date stays YYYY-MM-DD

const g = globalThis as unknown as { __tsPool?: Pool; __tsMigrated?: Promise<void> };

function pool(): Pool {
  if (!g.__tsPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new HttpError(503, "DATABASE_URL is not configured on the server");
    const local = /localhost|127\.0\.0\.1/.test(url);
    g.__tsPool = new Pool({
      connectionString: url,
      ssl: local || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 10_000,
    });
  }
  return g.__tsPool;
}

async function migrate() {
  if (!g.__tsMigrated) {
    g.__tsMigrated = (async () => {
      const c = await pool().connect();
      try {
        await c.query("SELECT pg_advisory_lock(424242)");
        await c.query(SCHEMA_SQL);
      } finally {
        await c.query("SELECT pg_advisory_unlock(424242)").catch(() => {});
        c.release();
      }
    })().catch((e) => {
      g.__tsMigrated = undefined;
      throw e;
    });
  }
  return g.__tsMigrated;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
  }
}

export type Db = Pick<PoolClient, "query">;

export async function db(): Promise<Pool> {
  await migrate();
  return pool();
}

/** Run fn inside one transaction. Everything commits together or nothing does. */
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
