import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/db/schema";
import { runMigrations } from "@/db/migrate";
import type { Db } from "@/db/client";

export type TestDatabase = {
  db: Db;
  close: () => Promise<void>;
};

/**
 * Boots a real in-memory Postgres (PGlite) and applies every migration.
 * In-memory means each test file gets a clean, isolated database with no
 * on-disk lock contention.
 */
export async function freshDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  await client.waitReady;
  const db = drizzle(client, { schema }) as unknown as Db;
  await runMigrations(db);
  return {
    db,
    close: () => client.close(),
  };
}
