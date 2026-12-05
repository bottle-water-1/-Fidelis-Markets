import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { auditEvents } from "@/db/schema";
import type { Executor } from "@/db/client";

export { auditActionLabel, auditTargetLabel } from "@/lib/audit-labels";

export type AuditInput = {
  actorType: "user" | "staff" | "system";
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  ip?: string | null;
  before?: unknown;
  after?: unknown;
  /** Optional backdating used by seed data; defaults to now(). */
  createdAt?: Date;
};

export async function recordAudit(exec: Executor, input: AuditInput): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(auditEvents).values({
    id,
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    actorEmail: input.actorEmail ?? null,
    actorRole: input.actorRole ?? null,
    action: input.action,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    ip: input.ip ?? null,
    before: input.before === undefined ? null : input.before,
    after: input.after === undefined ? null : input.after,
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  });
  return id;
}

export type AuditEvent = {
  id: string;
  actorType: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
};

export async function listAuditEvents(
  exec: Executor,
  opts: { limit?: number; offset?: number; action?: string } = {},
): Promise<AuditEvent[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);

  const rows = await exec
    .select()
    .from(auditEvents)
    .where(opts.action ? eq(auditEvents.action, opts.action) : undefined)
    .orderBy(desc(auditEvents.createdAt))
    .limit(limit)
    .offset(offset);

  return rows.map((row) => ({
    id: row.id,
    actorType: row.actorType,
    actorId: row.actorId,
    actorEmail: row.actorEmail,
    actorRole: row.actorRole,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    ip: row.ip,
    before: row.before,
    after: row.after,
    createdAt: row.createdAt.toISOString(),
  }));
}
