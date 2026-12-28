import path from "node:path";
import { sql, type SQL } from "drizzle-orm";
import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { PgTransaction } from "drizzle-orm/pg-core";
import type { Pool } from "pg";
import * as schema from "./schema";
import { runMigrations } from "./migrate";

/**
 * One type covers both the pooled Postgres client and PGlite, so repositories
 * are written once and run unchanged in production, local dev and tests.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = PgTransaction<PgQueryResultHKT, typeof schema>;
export type Executor = Db | Tx;

export type Driver = "postgres" | "pglite";

/**
 * Typed access to raw SQL results. Drizzle's `execute` is generic over the
 * driver's result kind, so this helper keeps the cast in one place.
 */
export async function queryRows<T>(exec: Executor, query: SQL): Promise<T[]> {
  const result = (await exec.execute(query)) as unknown as { rows: T[] };
  return result.rows;
}

type Cached = {
  db?: Db;
  promise?: Promise<Db>;
  pool?: Pool;
  pglite?: { close: () => Promise<void> };
  driver?: Driver;
};

const cache = globalThis as unknown as { __fidelis?: Cached };
cache.__fidelis ??= {};

export function databaseDriver(): Driver {
  return process.env.DATABASE_URL ? "postgres" : "pglite";
}

export function requiresSsl(connectionString: string) {
  if (process.env.PGSSL === "false") return false;
  if (process.env.PGSSL === "true") return true;
  try {
    const url = new URL(connectionString);
    return !["localhost", "127.0.0.1", "::1", "host.docker.internal"].includes(url.hostname);
  } catch {
    return true;
  }
}

async function connect(): Promise<Db> {
  const connectionString = process.env.DATABASE_URL;

  if (connectionString) {
    const { Pool: PgPool } = await import("pg");
    const isServerless = Boolean(
      process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME,
    );
    const pool = new PgPool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX ?? (isServerless ? 3 : 5)),
      idleTimeoutMillis: 60_000,
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
      application_name: "fidelis-markets",
      ...(requiresSsl(connectionString)
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    });
    pool.on("error", (error) => {
      console.error("[db] idle client error", error.message);
    });
    cache.__fidelis!.pool = pool;
    cache.__fidelis!.driver = "postgres";
    const db = drizzleNode(pool, { schema }) as unknown as Db;
    if (process.env.AUTO_MIGRATE === "true") {
      await runMigrations(db);
    }
    return db;
  }

  // PGlite is a real Postgres compiled to WebAssembly: no native binary, no
  // server, no Docker. Used for local development and the test suite.
  const dataDir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dataDir);
  await client.waitReady;
  cache.__fidelis!.pglite = client;
  cache.__fidelis!.driver = "pglite";
  const db = drizzlePglite(client, { schema }) as unknown as Db;
  await runMigrations(db);
  return db;
}

/**
 * Lazily connects once per process and reuses the connection across hot reloads.
 * Resolves to a shared client; always await it.
 */
export function getDb(): Promise<Db> {
  if (cache.__fidelis!.db) return Promise.resolve(cache.__fidelis!.db);
  cache.__fidelis!.promise ??= connect().then((db) => {
    cache.__fidelis!.db = db;
    return db;
  });
  return cache.__fidelis!.promise;
}

/** Runs `fn` inside a transaction, rolling back on any thrown error. */
export async function withTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
  db?: Db,
): Promise<T> {
  const client = db ?? (await getDb());
  return client.transaction(async (tx) => fn(tx as unknown as Tx)) as Promise<T>;
}

export async function closeDb() {
  const current = cache.__fidelis;
  if (!current) return;
  try {
    if (current.pool) await current.pool.end();
    if (current.pglite) await current.pglite.close();
  } catch {
    /* already closed */
  }
  delete current.db;
  delete current.promise;
  delete current.pool;
  delete current.pglite;
  delete current.driver;
}

export async function databaseInfo() {
  const db = await getDb();
  const rows = await queryRows<{ version?: string }>(db, sql`select version() as version`);
  const raw = String(rows[0]?.version ?? "unknown");
  return {
    driver: databaseDriver(),
    version: raw.split(",")[0] ?? raw,
  };
}
