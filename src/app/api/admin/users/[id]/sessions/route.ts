import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sessions } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { revokeAllSessions } from "@/lib/auth/session-core";
import { SecurityError } from "@/lib/hardening";
import { findUserById } from "@/lib/users";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;
  const { id } = await context.params;

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const rows = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, id), eq(sessions.audience, "user")))
      .orderBy(desc(sessions.createdAt))
      .limit(200);

    const now = Date.now();
    const list = rows.map((row) => ({
      id: row.id,
      ip: row.ip,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      active: !row.revokedAt && row.expiresAt.getTime() > now,
    }));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_sessions_listed",
      targetType: "user",
      targetId: id,
      ip,
      after: { count: list.length },
    });

    return NextResponse.json({ ok: true, sessions: list });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    await revokeAllSessions(db, id, "user");

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_sessions_revoked",
      targetType: "user",
      targetId: id,
      ip,
      after: { audience: "user", revoked: true },
    });

    return NextResponse.json({ ok: true, revoked: true });
  } catch (error) {
    return apiError(error);
  }
}
