import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { getSetting, listSettings, setSetting } from "@/lib/db";
import { listAuditEvents, recordAudit } from "@/lib/audit";
import { auditActionLabel, auditTargetLabel } from "@/lib/audit-labels";
import {
  assertPlatformOperational,
  getPlatformStatus,
  isOperationalStatus,
  isReadOnlyStatus,
  PlatformStatusError,
  PLATFORM_PAUSED_MESSAGE,
} from "@/lib/platform-status";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

test("settings round-trip and upsert in place", async () => {
  const db = await fresh();
  assert.equal(await getSetting(db, "missing"), null);

  await setSetting(db, "platform_status", "operational");
  assert.equal(await getSetting(db, "platform_status"), "operational");

  await setSetting(db, "platform_status", "maintenance");
  assert.equal(await getSetting(db, "platform_status"), "maintenance");

  const all = await listSettings(db);
  assert.equal(all.length, 1);
  assert.equal(all[0].key, "platform_status");
  assert.equal(all[0].value, "maintenance");
  assert.ok(all[0].updated_at);
});

test("platform status gates actions with a neutral error", async () => {
  const db = await fresh();

  assert.equal(await getPlatformStatus(db), "operational");
  await assertPlatformOperational(db);
  assert.equal(isOperationalStatus("operational"), true);
  assert.equal(isReadOnlyStatus("degraded"), true);
  assert.equal(isReadOnlyStatus("maintenance"), true);
  assert.equal(isOperationalStatus("maintenance"), false);

  await setSetting(db, "platform_status", "maintenance");
  assert.equal(await getPlatformStatus(db), "maintenance");
  await assert.rejects(
    () => assertPlatformOperational(db),
    (error: unknown) => {
      assert.ok(error instanceof PlatformStatusError);
      assert.equal(error.message, PLATFORM_PAUSED_MESSAGE);
      assert.equal(error.code, "platform_unavailable");
      assert.equal(error.status, 503);
      return true;
    },
  );

  await setSetting(db, "platform_status", "unknown");
  assert.equal(await getPlatformStatus(db), "operational");
});

test("audit events are appended and listed newest-first", async () => {
  const db = await fresh();

  await recordAudit(db, {
    actorType: "staff",
    actorEmail: "admin@fidelismarkets.demo",
    actorRole: "super_admin",
    action: "staff.login",
    ip: "203.0.113.5",
    createdAt: new Date(Date.now() - 60_000),
  });
  await recordAudit(db, {
    actorType: "user",
    actorEmail: "client@example.com",
    action: "user.registered",
    createdAt: new Date(),
  });

  const events = await listAuditEvents(db);
  assert.equal(events.length, 2);
  assert.equal(events[0].action, "user.registered");
  assert.equal(events[1].action, "staff.login");

  const filtered = await listAuditEvents(db, { action: "staff.login" });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].ip, "203.0.113.5");
});

test("audit labels never expose demo wording", () => {
  assert.equal(auditActionLabel("demo_trade.opened"), "Trade opened");
  assert.equal(auditActionLabel("admin.demo_trade_entered"), "Admin trade entered");
  assert.equal(auditActionLabel("seed.demo_refresh"), "Seed data refreshed");
  assert.equal(auditActionLabel("unknown.demo_action"), "Unknown Action");
  assert.equal(auditTargetLabel("demo_trade"), "Trade");
  assert.equal(auditTargetLabel("demo_trading_limits"), "Trading limits");
});

test("rate limiter enforces a shared fixed window and resets", async () => {
  const db = await fresh();

  const first = await rateLimit("login:1.2.3.4", 2, 60_000, db);
  const second = await rateLimit("login:1.2.3.4", 2, 60_000, db);
  const third = await rateLimit("login:1.2.3.4", 2, 60_000, db);

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(third.ok, false);
  assert.ok(third.retryAfterMs > 0);

  // A different key has its own window.
  assert.equal((await rateLimit("login:5.6.7.8", 2, 60_000, db)).ok, true);

  await resetRateLimits(db);
  assert.equal((await rateLimit("login:1.2.3.4", 2, 60_000, db)).ok, true);
});

test("rate limiter windows expire", async () => {
  const db = await fresh();

  assert.equal((await rateLimit("short", 1, 200, db)).ok, true);
  assert.equal((await rateLimit("short", 1, 200, db)).ok, false);

  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal((await rateLimit("short", 1, 200, db)).ok, true);
});
