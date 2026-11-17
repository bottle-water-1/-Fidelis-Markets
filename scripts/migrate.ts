import path from "node:path";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  /* .env is optional */
}

async function main() {
  const { getDb, closeDb, databaseInfo } = await import("@/db/client");
  const { runMigrations } = await import("@/db/migrate");

  const db = await getDb();
  const result = await runMigrations(db);
  const info = await databaseInfo();

  console.log("");
  console.log("  Fidelis Markets — migrations");
  console.log("  ------------------------------------------------");
  console.log(`  Driver          ${info.driver}`);
  console.log(`  Server          ${info.version}`);
  console.log(`  Applied         ${result.applied.length === 0 ? "none" : result.applied.join(", ")}`);
  console.log(`  Already up      ${result.skipped.length}`);
  console.log("");

  await closeDb();
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exitCode = 1;
});
