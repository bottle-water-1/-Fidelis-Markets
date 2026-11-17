import { eq, sql } from "drizzle-orm";
import { settings } from "@/db/schema";
import { queryRows, type Executor } from "@/db/client";

export {
  getDb,
  closeDb,
  withTransaction,
  databaseInfo,
  databaseDriver,
  queryRows,
} from "@/db/client";
export type { Db, Tx, Executor } from "@/db/client";

export async function getSetting(exec: Executor, key: string): Promise<string | null> {
  const rows = await exec.select({ value: settings.value }).from(settings).where(eq(settings.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

export async function setSetting(exec: Executor, key: string, value: string): Promise<void> {
  await exec
    .insert(settings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date() },
    });
}

export async function listSettings(exec: Executor) {
  const rows = await exec
    .select({ key: settings.key, value: settings.value, updatedAt: settings.updatedAt })
    .from(settings)
    .orderBy(settings.key);

  return rows.map((row) => ({
    key: row.key,
    value: row.value,
    updated_at: row.updatedAt.toISOString(),
  }));
}

export async function isDemoMode(exec: Executor): Promise<boolean> {
  // Safe default: if the flag is missing we are in a demo, never live.
  return (await getSetting(exec, "demo_mode")) !== "false";
}

export async function platformStatus(exec: Executor): Promise<string> {
  return (await getSetting(exec, "platform_status")) ?? "operational";
}

/** Counts used by the health endpoint; cheap enough for a liveness probe. */
export async function databaseHealth(exec: Executor) {
  const started = Date.now();
  const rows = await queryRows<{ ok: number }>(exec, sql`select 1 as ok`);
  return {
    ok: rows[0]?.ok === 1,
    latencyMs: Date.now() - started,
  };
}
