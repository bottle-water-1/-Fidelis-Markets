import crypto from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  approvalRequests,
  impersonationEvents,
  sessions,
  staffUsers,
  stepUpEvents,
  users,
  userProfiles,
} from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { can, type Permission, type StaffRole } from "@/lib/rbac";

export const STEP_UP_WINDOW_MS = 10 * 60 * 1000;
export const IMPERSONATION_COOKIE = "fm_view_as";

export class SecurityError extends Error {
  code: "step_up_required" | "not_allowed" | "not_found" | "invalid_state";
  constructor(code: SecurityError["code"], message: string) {
    super(message);
    this.name = "SecurityError";
    this.code = code;
  }
}

/* -------------------------------------------------------------------------- */
/* Step-up authentication                                                      */
/* -------------------------------------------------------------------------- */

export async function hasRecentStepUp(exec: Executor, staffId: string): Promise<boolean> {
  const rows = await exec
    .select({ lastStepUpAt: staffUsers.lastStepUpAt })
    .from(staffUsers)
    .where(eq(staffUsers.id, staffId))
    .limit(1);
  const at = rows[0]?.lastStepUpAt;
  return Boolean(at && Date.now() - at.getTime() < STEP_UP_WINDOW_MS);
}

export async function assertRecentStepUp(exec: Executor, staffId: string): Promise<void> {
  if (!(await hasRecentStepUp(exec, staffId))) {
    throw new SecurityError(
      "step_up_required",
      "Confirm your password or authenticator code before continuing.",
    );
  }
}

export async function recordStepUp(
  db: Db,
  input: { staffId: string; method: "totp" | "password"; ip?: string | null },
) {
  await db.transaction(async (tx) => {
    await tx
      .update(staffUsers)
      .set({ lastStepUpAt: new Date() })
      .where(eq(staffUsers.id, input.staffId));
    await tx.insert(stepUpEvents).values({
      id: crypto.randomUUID(),
      staffId: input.staffId,
      method: input.method,
      ip: input.ip ?? null,
    });
    await recordAudit(tx as unknown as Executor, {
      actorType: "staff",
      actorId: input.staffId,
      action: "staff.step_up",
      after: { method: input.method },
      ip: input.ip ?? null,
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Maker / checker dual control                                                */
/* -------------------------------------------------------------------------- */

export type ApprovalKind =
  | "withdrawal.approve"
  | "deposit.approve"
  | "ledger.adjust"
  | "loan.disburse"
  | "plan.payout"
  | "user.status";

export async function dualControlEnabled(exec: Executor): Promise<boolean> {
  const rows = await queryRows<{ value: string }>(
    exec,
    sql`select value from settings where key = 'dual_control_enabled'`,
  );
  return rows[0]?.value === "true";
}

/**
 * Creates a pending approval and reports whether the caller should apply the
 * action immediately (single-control mode) or wait for a second staff member.
 */
export async function requestApproval(
  db: Db,
  input: {
    kind: ApprovalKind;
    targetType: string;
    targetId: string;
    makerId: string;
    makerRole: StaffRole;
    permission: Permission;
    payload?: Record<string, unknown>;
  },
): Promise<{ id: string; requiresApproval: boolean }> {
  if (!(await canStaff(db, input.makerRole, input.permission))) {
    throw new SecurityError("not_allowed", "You do not have permission for this action.");
  }
  if (!(await dualControlEnabled(db))) {
    return { id: "", requiresApproval: false };
  }
  const id = crypto.randomUUID();
  await db.insert(approvalRequests).values({
    id,
    kind: input.kind,
    targetType: input.targetType,
    targetId: input.targetId,
    makerId: input.makerId,
    status: "pending",
    payload: input.payload ?? {},
  });
  await recordAudit(db, {
    actorType: "staff",
    actorId: input.makerId,
    action: "approval.requested",
    targetType: input.targetType,
    targetId: input.targetId,
    after: { kind: input.kind },
  });
  return { id, requiresApproval: true };
}

async function canStaff(db: Executor, role: StaffRole, permission: Permission) {
  return can(role, permission);
}

export async function listPendingApprovals(exec: Executor) {
  const rows = await exec
    .select({
      request: approvalRequests,
      maker: staffUsers.name,
    })
    .from(approvalRequests)
    .innerJoin(staffUsers, eq(staffUsers.id, approvalRequests.makerId))
    .where(eq(approvalRequests.status, "pending"))
    .orderBy(desc(approvalRequests.createdAt))
    .limit(100);
  return rows.map((r) => ({
    id: r.request.id,
    kind: r.request.kind,
    targetType: r.request.targetType,
    targetId: r.request.targetId,
    makerId: r.request.makerId,
    makerName: r.maker,
    payload: r.request.payload,
    createdAt: r.request.createdAt.toISOString(),
  }));
}

/**
 * Checks the maker/checker separation and, on approval, runs the supplied
 * mutation inside a database transaction. No action is committed on rejection.
 */
export async function decideApproval(
  db: Db,
  input: {
    id: string;
    checkerId: string;
    checkerRole: StaffRole;
    permission: Permission;
    decision: "approved" | "rejected";
    reason?: string;
    apply?: (tx: Db) => Promise<void>;
  },
) {
  const [request] = await db
    .select()
    .from(approvalRequests)
    .where(eq(approvalRequests.id, input.id))
    .limit(1);
  if (!request || request.status !== "pending") {
    throw new SecurityError("not_found", "Approval request not found or already decided.");
  }
  if (request.makerId === input.checkerId) {
    throw new SecurityError("not_allowed", "The maker cannot also approve this request.");
  }
  if (!(await canStaff(db, input.checkerRole, input.permission))) {
    throw new SecurityError("not_allowed", "You do not have permission to check this request.");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(approvalRequests)
      .set({
        status: input.decision,
        checkerId: input.checkerId,
        decisionReason: input.reason?.trim() || null,
        decidedAt: new Date(),
      })
      .where(and(eq(approvalRequests.id, input.id), eq(approvalRequests.status, "pending")));
    if (input.decision === "approved" && input.apply) {
      await input.apply(tx as Db);
    }
    await recordAudit(tx as unknown as Executor, {
      actorType: "staff",
      actorId: input.checkerId,
      action: `approval.${input.decision}`,
      targetType: request.targetType,
      targetId: request.targetId,
      after: { kind: request.kind, reason: input.reason ?? "" },
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Impersonation (view as user)                                                */
/* -------------------------------------------------------------------------- */

export async function startImpersonation(
  db: Db,
  input: { staffId: string; userId: string; reason: string; ip?: string | null },
) {
  if (input.reason.trim().length < 8) {
    throw new SecurityError("invalid_state", "Provide a reason of at least 8 characters.");
  }
  const id = crypto.randomUUID();
  await db.insert(impersonationEvents).values({
    id,
    staffId: input.staffId,
    userId: input.userId,
    reason: input.reason.trim(),
  });
  await recordAudit(db, {
    actorType: "staff",
    actorId: input.staffId,
    action: "impersonation.started",
    targetType: "user",
    targetId: input.userId,
    after: { reason: input.reason.trim() },
    ip: input.ip ?? null,
  });
  return id;
}

export async function activeImpersonation(exec: Executor, eventId: string) {
  const rows = await exec
    .select({
      event: impersonationEvents,
      email: users.email,
      displayName: userProfiles.displayName,
    })
    .from(impersonationEvents)
    .innerJoin(users, eq(users.id, impersonationEvents.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(
      and(eq(impersonationEvents.id, eventId), isNull(impersonationEvents.endedAt)),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.event.id,
    staffId: row.event.staffId,
    userId: row.event.userId,
    email: row.email,
    displayName: row.displayName ?? row.email,
  };
}

export async function endImpersonation(db: Db, input: { eventId: string; staffId: string }) {
  const active = await activeImpersonation(db, input.eventId);
  if (!active || active.staffId !== input.staffId) return false;
  await db
    .update(impersonationEvents)
    .set({ endedAt: new Date() })
    .where(eq(impersonationEvents.id, input.eventId));
  await recordAudit(db, {
    actorType: "staff",
    actorId: input.staffId,
    action: "impersonation.ended",
    targetType: "user",
    targetId: active.userId,
  });
  return true;
}

/* -------------------------------------------------------------------------- */
/* Admin session management                                                    */
/* -------------------------------------------------------------------------- */

export async function listAdminSessions(exec: Executor) {
  const rows = await exec
    .select({
      id: sessions.id,
      userId: sessions.userId,
      ip: sessions.ip,
      userAgent: sessions.userAgent,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
      email: staffUsers.email,
      name: staffUsers.name,
    })
    .from(sessions)
    .innerJoin(staffUsers, eq(staffUsers.id, sessions.userId))
    .where(eq(sessions.audience, "admin"))
    .orderBy(desc(sessions.createdAt))
    .limit(200);
  return rows.map((r) => ({
    id: r.id,
    staffId: r.userId,
    email: r.email,
    name: r.name,
    ip: r.ip,
    userAgent: r.userAgent,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    active: r.expiresAt.getTime() > Date.now(),
  }));
}

export async function revokeSessionById(db: Db, id: string) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, id));
}

export async function isIpAllowed(exec: Executor, ip: string): Promise<boolean> {
  const rows = await queryRows<{ value: string }>(
    exec,
    sql`select value from settings where key = 'admin_ip_allowlist'`,
  );
  const raw = rows[0]?.value?.trim();
  if (!raw) return true;
  const allowed = raw.split(",").map((item) => item.trim()).filter(Boolean);
  return allowed.includes(ip);
}
