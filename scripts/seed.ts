import path from "node:path";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  /* .env is optional */
}

async function main() {
  const { openSeedDatabase, seedDatabase } = await import("./seed-lib");
  const { db, label, close } = await openSeedDatabase();

  try {
    const summary = await seedDatabase(db);
    console.log("");
    console.log("  Fidelis Markets — database seeded");
    console.log("  ------------------------------------------------");
    console.log(`  Database        ${label}`);
    console.log(`  Users created   ${summary.usersCreated}`);
    console.log(`  Staff created   ${summary.staffCreated}`);
    console.log(`  Postings added  ${summary.transactions}`);
    console.log("");
    console.log("  Client sign-in");
    console.log(`    ${summary.userEmail} / ${summary.userPassword}`);
    console.log("  Staff sign-in (super admin)");
    console.log(`    ${summary.adminEmail} / ${summary.adminPassword}`);
    console.log("  Create additional staff logins in-app at /admin/staff (super admin only)");
    console.log("");
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exitCode = 1;
});
