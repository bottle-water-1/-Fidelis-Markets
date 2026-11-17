import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sessions, users } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { revokeAllSessions } from "@/lib/auth/session-core";
import { getCurrentKycApplication } from "@/lib/kyc";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";
import { notify } from "@/lib/notifications";
import { SecurityError } from "@/lib/hardening";
import { findUserById, setUserStatus } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { updateUserAdminSchema } from "@/lib/validation-extended";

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

    const [kyc, balanceCents, activity, sessionRows] = await Promise.all([
      getCurrentKycApplication(db, id),
      userCashBalanceCents(db, id),
      listUserTransactions(db, id, 10),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(sessions)
        .where(
          and(
            eq(sessions.userId, id),
            eq(sessions.audience, "user"),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date()),
          ),
        ),
    ]);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_viewed",
      targetType: "user",
      targetId: id,
      ip,
    });

    return NextResponse.json({
      ok: true,
      user,
      kyc,
      balanceCents,
      sessions: Number(sessionRows[0]?.count ?? 0),
      activity,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;

  const parsed = await parseJson(request, updateUserAdminSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;
  if (Object.keys(input).length === 0) {
    return NextResponse.json({ error: "Provide at least one field to update." }, { status: 400 });
  }

  try {
    const beforeRows = await db
      .select({ status: users.status, adminNotes: users.adminNotes, locale: users.locale })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!beforeRows[0]) throw new SecurityError("not_found", "User not found.");
    const before = beforeRows[0];

    const nextStatus = input.status ?? before.status;
    await db.transaction(async (tx) => {
      if (input.status) await setUserStatus(tx, id, input.status);
      const patch: Partial<typeof users.$inferInsert> = {};
      if (input.adminNotes !== undefined) patch.adminNotes = input.adminNotes;
      if (input.locale !== undefined) patch.locale = input.locale;
      if (Object.keys(patch).length > 0) await tx.update(users).set(patch).where(eq(users.id, id));
    });

    const sessionRevoked =
      Boolean(input.status) && (nextStatus === "suspended" || nextStatus === "closed");
    if (sessionRevoked) await revokeAllSessions(db, id, "user");

    await notify(db, {
      userId: id,
      type: "security",
      title: "Account settings updated",
      body:
        input.status && input.status !== before.status
          ? `Your account status is now ${input.status.replaceAll("_", " ")}.`
          : "An administrator updated your account details.",
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_updated",
      targetType: "user",
      targetId: id,
      ip,
      before: {
        status: before.status,
        adminNotes: before.adminNotes,
        locale: before.locale,
      },
      after: {
        status: nextStatus,
        adminNotes: input.adminNotes ?? before.adminNotes,
        locale: input.locale ?? before.locale,
        sessionsRevoked: sessionRevoked,
      },
    });

    const user = await findUserById(db, id);
    return NextResponse.json({ ok: true, user });
  } catch (error) {
    return apiError(error);
  }
}
