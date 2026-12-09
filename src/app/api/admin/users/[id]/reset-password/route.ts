import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { users } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { revokeAllSessions } from "@/lib/auth/session-core";
import { SecurityError } from "@/lib/hardening";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

/** Generates a strong temporary password, returns it once, and revokes sessions. */
function temporaryPassword() {
  const random = crypto
    .randomBytes(18)
    .toString("base64url")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 16)
    .padEnd(16, "7");
  return `Tmp${random}A1!`;
}

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    await db.update(users).set({ passwordHash }).where(eq(users.id, id));
    await revokeAllSessions(db, id, "user");

    await notify(db, {
      userId: id,
      type: "security",
      title: "Password reset by administrator",
      body: "An administrator reset your password. All existing sessions were signed out. If you did not expect this, contact support.",
    }, {
      email: {
        to: user.email,
        subject: "Your password was reset",
        text: `An administrator reset your Fidelis Markets password.\n\nTemporary password: ${password}\n\nFor security, sign in and change this password immediately. All existing sessions were signed out.`,
      },
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_password_reset",
      targetType: "user",
      targetId: id,
      ip,
      after: { sessionsRevoked: true, temporaryPasswordReturnedOnce: true },
    });

    return NextResponse.json({ ok: true, password });
  } catch (error) {
    return apiError(error);
  }
}
