import fs from "node:fs";
import path from "node:path";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  /* .env is optional */
}

/**
 * Wipes the database and reseeds it.
 *
 * - With DATABASE_URL: drops and recreates the `public` schema, then migrates.
 * - Without: deletes the local PGlite directory and starts from an empty store.
 */
async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (connectionString) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString,
      max: 1,
      ssl:
        process.env.PGSSL === "false"
          ? undefined
          : /localhost|127\.0\.0\.1/.test(connectionString)
            ? undefined
            : { rejectUnauthorized: false },
    });
    console.log("  Dropping schema public...");
    await pool.query("drop schema if exists public cascade");
    await pool.query("create schema public");
    await pool.end();
  } else {
    const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  const { openSeedDatabase, seedDatabase } = await import("./seed-lib");
  const { db, label, close } = await openSeedDatabase();

  try {
    const summary = await seedDatabase(db);
    console.log("");
    console.log("  Fidelis Markets — database reset complete");
    console.log(`  Database        ${label}`);
    console.log(`  Users created   ${summary.usersCreated}`);
    console.log(`  Staff created   ${summary.staffCreated}`);
    console.log(`  Postings added  ${summary.transactions}`);
    console.log("");
    console.log(`  Client   ${summary.userEmail} / ${summary.userPassword}`);
    console.log(`  Staff    ${summary.adminEmail} / ${summary.adminPassword}`);
    console.log("");
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error("Reset failed:", error);
  process.exitCode = 1;
});
