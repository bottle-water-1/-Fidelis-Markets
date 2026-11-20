import crypto from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sessions, userProfiles, users } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { revokeAllSessions } from "@/lib/auth/session-core";
import { getCurrentKycApplication } from "@/lib/kyc";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";
import { notify } from "@/lib/notifications";
import { SecurityError } from "@/lib/hardening";
import { findUserByEmail, findUserById, setUserStatus } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { deleteUserSchema, updateUserAdminSchema } from "@/lib/validation-extended";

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
        .select({ id: sessions.id })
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
      after: { email: user.email },
    });

    return NextResponse.json({
      ok: true,
      user,
      kyc,
      balanceCents,
      sessions: sessionRows.length,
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
      .select({
        status: users.status,
        adminNotes: users.adminNotes,
        locale: users.locale,
        email: users.email,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        displayName: userProfiles.displayName,
        phone: userProfiles.phone,
        country: userProfiles.country,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.id, id))
      .limit(1);
    if (!beforeRows[0]) throw new SecurityError("not_found", "User not found.");
    const before = beforeRows[0];

    const emailChanged = Boolean(input.email && input.email !== before.email);
    if (emailChanged) {
      const collision = await findUserByEmail(db, input.email!);
      if (collision && collision.id !== id) {
        return NextResponse.json({ error: "That email address is already in use." }, { status: 409 });
      }
    }

    const nextStatus = input.status ?? before.status;
    await db.transaction(async (tx) => {
      if (input.status) await setUserStatus(tx, id, input.status);

      const userPatch: Partial<typeof users.$inferInsert> = {};
      if (input.adminNotes !== undefined) userPatch.adminNotes = input.adminNotes;
      if (input.locale !== undefined) userPatch.locale = input.locale;
      if (emailChanged) {
        userPatch.email = input.email;
        userPatch.emailVerifiedAt = null;
      }
      if (Object.keys(userPatch).length > 0) {
        await tx.update(users).set(userPatch).where(eq(users.id, id));
      }

      const profilePatch: Partial<typeof userProfiles.$inferInsert> = {};
      if (input.firstName !== undefined) profilePatch.firstName = input.firstName;
      if (input.lastName !== undefined) profilePatch.lastName = input.lastName;
      if (input.displayName !== undefined) profilePatch.displayName = input.displayName;
      if (input.phone !== undefined) profilePatch.phone = input.phone;
      if (input.country !== undefined) profilePatch.country = input.country;
      if (Object.keys(profilePatch).length > 0) {
        await tx
          .insert(userProfiles)
          .values({ userId: id, ...profilePatch })
          .onConflictDoUpdate({
            target: userProfiles.userId,
            set: profilePatch,
          });
      }
    });

    const sessionRevoked =
      emailChanged || (Boolean(input.status) && (nextStatus === "suspended" || nextStatus === "closed"));
    if (sessionRevoked) await revokeAllSessions(db, id, "user");

    const changed: string[] = [];
    if (input.status && input.status !== before.status) changed.push("account status");
    if (emailChanged) changed.push("email address");
    if (
      input.firstName !== undefined ||
      input.lastName !== undefined ||
      input.displayName !== undefined ||
      input.phone !== undefined ||
      input.country !== undefined
    ) {
      changed.push("profile details");
    }
    if (input.locale !== undefined) changed.push("language");

    await notify(db, {
      userId: id,
      type: "security",
      title: "Account settings updated",
      body: changed.length
        ? `An administrator updated your ${changed.join(", ")} in this demo portal.`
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
        email: before.email,
        firstName: before.firstName,
        lastName: before.lastName,
        displayName: before.displayName,
        phone: before.phone,
        country: before.country,
      },
      after: {
        status: nextStatus,
        adminNotes: input.adminNotes ?? before.adminNotes,
        locale: input.locale ?? before.locale,
        email: input.email ?? before.email,
        firstName: input.firstName ?? before.firstName,
        lastName: input.lastName ?? before.lastName,
        displayName: input.displayName ?? before.displayName,
        phone: input.phone === undefined ? before.phone : input.phone,
        country: input.country === undefined ? before.country : input.country,
        sessionsRevoked: sessionRevoked,
      },
    });

    const user = await findUserById(db, id);
    return NextResponse.json({ ok: true, user });
  } catch (error) {
    return apiError(error);
  }
}

/**
 * Soft delete: anonymises identity fields and blocks sign-in while preserving
 * ledger, audit and deposit history for reconciliation.
 */
export async function DELETE(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, deleteUserSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const before = await findUserById(db, id);
    if (!before) throw new SecurityError("not_found", "User not found.");

    const anonymizedEmail = `deleted+${id}@invalid.example`;
    const anonymizedNotes = [
      before.adminNotes,
      `Account anonymized by admin ${staff.email} on ${new Date().toISOString()}`,
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 5000);

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          email: anonymizedEmail,
          status: "closed",
          emailVerifiedAt: null,
          passwordHash: crypto.randomBytes(32).toString("hex"),
          totpEnabled: false,
          totpSecret: null,
          adminNotes: anonymizedNotes,
        })
        .where(eq(users.id, id));
      await tx
        .update(userProfiles)
        .set({
          firstName: "Deleted",
          lastName: "User",
          displayName: "Deleted user",
          phone: null,
          country: null,
          username: null,
          referralId: null,
          updatedAt: new Date(),
        })
        .where(eq(userProfiles.userId, id));
    });

    await revokeAllSessions(db, id, "user");

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_deleted",
      targetType: "user",
      targetId: id,
      ip,
      before: {
        email: before.email,
        status: before.status,
        firstName: before.firstName,
        lastName: before.lastName,
      },
      after: {
        email: anonymizedEmail,
        status: "closed",
        anonymized: true,
        historyRetained: true,
      },
    });

    return NextResponse.json({
      ok: true,
      user: { id, email: anonymizedEmail, status: "closed", anonymized: true },
    });
  } catch (error) {
    return apiError(error);
  }
}
