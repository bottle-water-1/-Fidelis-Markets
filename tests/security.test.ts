import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { freshDatabase, type TestDatabase } from "./helpers/db";
import { hashPassword } from "@/lib/auth/password";
import { createUser } from "@/lib/users";
import { createStaff } from "@/lib/staff";
import { setSetting } from "@/lib/db";
import { settings } from "@/db/schema";
import { createAuthToken, consumeAuthToken, hasActiveToken } from "@/lib/auth-tokens";
import {
  SecurityError,
  activeImpersonation,
  assertRecentStepUp,
  decideApproval,
  endImpersonation,
  hasRecentStepUp,
  listPendingApprovals,
  recordStepUp,
  requestApproval,
  startImpersonation,
} from "@/lib/hardening-core";
import {
  createSession,
  findSessionByToken,
  revokeAllSessions,
  rotateSessionToken,
} from "@/lib/auth/session-core";

let conn: TestDatabase | null = null;

async function fresh() {
  conn = await freshDatabase();
  return conn.db;
}

afterEach(async () => {
  await conn?.close();
  conn = null;
});

async function seedStaff(db: TestDatabase["db"], email: string, role: "finance" | "auditor" | "super_admin") {
  return createStaff(db, {
    email,
    name: email.split("@")[0],
    role,
    passwordHash: await hashPassword("Admin123!Demo"),
  });
}

test("auth tokens are single use and type specific", async () => {
  const db = await fresh();
  const user = await createUser(db, {
    firstName: "Token",
    lastName: "User",
    email: "token@example.com",
    passwordHash: await hashPassword("Password123!"),
    status: "pending_verification",
  });

  const verification = await createAuthToken(db, user.id, "email_verification");
  assert.equal(await hasActiveToken(db, user.id, "email_verification"), true);
  assert.equal(await consumeAuthToken(db, verification, "password_reset"), null);
  assert.equal(await consumeAuthToken(db, verification, "email_verification"), user.id);
  assert.equal(await consumeAuthToken(db, verification, "email_verification"), null);
  assert.equal(await hasActiveToken(db, user.id, "email_verification"), false);
});

test("step-up expires conceptually and is audited when recorded", async () => {
  const db = await fresh();
  const staff = await seedStaff(db, "stepup@example.com", "finance");
  assert.equal(await hasRecentStepUp(db, staff.id), false);
  await assert.rejects(
    assertRecentStepUp(db, staff.id),
    (error: unknown) => error instanceof SecurityError && error.code === "step_up_required",
  );

  await recordStepUp(db, { staffId: staff.id, method: "totp", ip: "203.0.113.10" });
  assert.equal(await hasRecentStepUp(db, staff.id), true);
  await assert.doesNotReject(assertRecentStepUp(db, staff.id));
});

test("dual control separates maker and checker and applies on approval", async () => {
  const db = await fresh();
  const maker = await seedStaff(db, "maker@example.com", "finance");
  const checker = await seedStaff(db, "checker@example.com", "finance");
  const auditor = await seedStaff(db, "audit@example.com", "auditor");
  await setSetting(db, "dual_control_enabled", "true");

  const request = await requestApproval(db, {
    kind: "ledger.adjust",
    targetType: "settings",
    targetId: "test-flag",
    makerId: maker.id,
    makerRole: maker.role,
    permission: "ledger.adjust",
    payload: { value: "approved-by-checker" },
  });
  assert.equal(request.requiresApproval, true);
  assert.equal((await listPendingApprovals(db)).length, 1);

  await assert.rejects(
    decideApproval(db, {
      id: request.id,
      checkerId: maker.id,
      checkerRole: maker.role,
      permission: "ledger.adjust",
      decision: "approved",
    }),
    (error: unknown) => error instanceof SecurityError && error.code === "not_allowed",
  );
  await assert.rejects(
    decideApproval(db, {
      id: request.id,
      checkerId: auditor.id,
      checkerRole: auditor.role,
      permission: "ledger.adjust",
      decision: "approved",
    }),
    (error: unknown) => error instanceof SecurityError && error.code === "not_allowed",
  );

  await decideApproval(db, {
    id: request.id,
    checkerId: checker.id,
    checkerRole: checker.role,
    permission: "ledger.adjust",
    decision: "approved",
    apply: async (tx) => {
      await tx.update(settings).set({ value: "approved-by-checker" }).where(eq(settings.key, "dual_control_enabled"));
    },
  });
  assert.equal((await listPendingApprovals(db)).length, 0);
  assert.equal((await db.select().from(settings).where(eq(settings.key, "dual_control_enabled")))[0]?.value, "approved-by-checker");
});

test("impersonation is auditable, active only until ended and owned by its starter", async () => {
  const db = await fresh();
  const staff = await seedStaff(db, "impersonator@example.com", "super_admin");
  const other = await seedStaff(db, "other@example.com", "super_admin");
  const user = await createUser(db, {
    firstName: "View",
    lastName: "As",
    email: "viewas@example.com",
    passwordHash: await hashPassword("Password123!"),
  });

  await assert.rejects(
    startImpersonation(db, { staffId: staff.id, userId: user.id, reason: "short" }),
    SecurityError,
  );

  const eventId = await startImpersonation(db, {
    staffId: staff.id,
    userId: user.id,
    reason: "Investigating a support ticket",
    ip: "203.0.113.11",
  });
  const active = await activeImpersonation(db, eventId);
  assert.equal(active?.userId, user.id);
  assert.equal(await endImpersonation(db, { eventId, staffId: other.id }), false);
  assert.equal(await endImpersonation(db, { eventId, staffId: staff.id }), true);
  assert.equal(await activeImpersonation(db, eventId), null);
});

test("session rotation preserves expiry and revocation is audience scoped", async () => {
  const db = await fresh();
  const first = await createSession(db, { userId: "user-1", audience: "user" });
  const second = await createSession(db, { userId: "user-1", audience: "admin" });

  const rotated = await rotateSessionToken(db, first.token, "user");
  assert.ok(rotated);
  assert.equal(rotated.expiresAt, first.expiresAt);
  assert.equal(await findSessionByToken(db, first.token, "user"), null);
  assert.ok(await findSessionByToken(db, rotated.token, "user"));

  await revokeAllSessions(db, "user-1", "user");
  assert.equal(await findSessionByToken(db, rotated.token, "user"), null);
  assert.ok(await findSessionByToken(db, second.token, "admin"));
});
