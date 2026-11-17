import { sql } from "drizzle-orm";
import { queryRows, type Db } from "./client";
import { MIGRATIONS } from "./migrations.generated";

export type MigrationResult = { applied: string[]; skipped: string[] };

function splitStatements(contents: string): string[] {
  return contents
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim().replace(/;$/, "").trim())
    .filter((statement) => statement.length > 0 && !statement.startsWith("--"));
}

/**
 * Forward-only migration runner. Works identically against pooled Postgres and
 * PGlite, records each applied file, and takes an advisory lock so two cold
 * serverless instances cannot race.
 *
 * Statements are inlined at build time by scripts/generate-migrations.ts, so no
 * filesystem access happens at runtime.
 */
export async function runMigrations(db: Db): Promise<MigrationResult> {
  return db.transaction(async (tx) => {
    if (process.env.DATABASE_URL) {
      // Serialise deploys/migrations across instances; released on commit.
      await tx.execute(sql`select pg_advisory_xact_lock(918273645)`);
    }

    await tx.execute(sql`
      create table if not exists schema_migrations (
        id         text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const existing = await queryRows<{ id: string }>(tx, sql`select id from schema_migrations`);
    const done = new Set(existing.map((row) => row.id));

    const applied: string[] = [];
    const skipped: string[] = [];

    for (const migration of MIGRATIONS) {
      if (done.has(migration.id)) {
        skipped.push(migration.id);
        continue;
      }
      for (const statement of splitStatements(migration.sql)) {
        await tx.execute(sql.raw(statement));
      }
      await tx.execute(sql`insert into schema_migrations (id) values (${migration.id})`);
      applied.push(migration.id);
    }

    return { applied, skipped };
  }) as Promise<MigrationResult>;
}

/** Migration ids that have not been recorded as applied yet. */
export async function pendingMigrationFiles(db: Db): Promise<string[]> {
  const rows = await queryRows<{ id: string }>(db, sql`
    select id from schema_migrations
  `).catch(() => []);
  const done = new Set(rows.map((row) => row.id));
  return MIGRATIONS.map((migration) => migration.id).filter((id) => !done.has(id));
}
