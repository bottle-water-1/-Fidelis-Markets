import { NextResponse } from "next/server";
import { authenticator } from "otplib";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { parseJson, loginSchema } from "@/lib/validation";
import { verifyPassword } from "@/lib/auth/password";
import { startUserSession } from "@/lib/auth/session";
import { findUserByEmail, getPasswordHash, markUserLogin } from "@/lib/users";
import { getUserSecurityFlags } from "@/lib/client-2fa";
import { userCashBalanceCents } from "@/lib/ledger";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Login additionally accepts a TOTP code for accounts with 2FA enabled. */
const clientLoginSchema = loginSchema.extend({
  code: z.string().trim().max(10).optional(),
});

export async function POST(request: Request) {
  const ip = clientIp(request);
  const parsed = await parseJson(request, clientLoginSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { email, password, code } = parsed.data;
  const limit = await rateLimit(`login:${ip}:${email}`, 10, 5 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a few minutes." },
      { status: 429 },
    );
  }

  const db = await getDb();
  const user = await findUserByEmail(db, email);
  const hash = user ? await getPasswordHash(db, user.id) : null;
  const valid = hash ? await verifyPassword(password, hash) : false;

  if (!user || !valid) {
    await recordAudit(db, {
      actorType: "user",
      actorEmail: email,
      action: "user.login_failed",
      ip,
    });
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  if (user.status === "suspended" || user.status === "closed") {
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.login_blocked",
      targetType: "user",
      targetId: user.id,
      ip,
      after: { status: user.status },
    });
    return NextResponse.json(
      { error: "Account unavailable. Please contact support." },
      { status: 403 },
    );
  }

  if (user.status === "pending_verification") {
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.login_blocked",
      targetType: "user",
      targetId: user.id,
      ip,
      after: { status: user.status, reason: "email_verification_required" },
    });
    return NextResponse.json(
      {
        error: "Verify your email address before signing in.",
        code: "email_verification_required",
        email: user.email,
      },
      { status: 403 },
    );
  }

  const security = await getUserSecurityFlags(db, user.id);
  if (security?.totpEnabled) {
    if (!code) {
      await recordAudit(db, {
        actorType: "user",
        actorId: user.id,
        actorEmail: user.email,
        action: "user.2fa_required",
        ip,
      });
      return NextResponse.json(
        { error: "Enter the 6-digit code from your authenticator app.", code: "totp_required" },
        { status: 401 },
      );
    }
    const validCode = security.totpSecret
      ? authenticator.verify({ token: code, secret: security.totpSecret })
      : false;
    if (!validCode) {
      await recordAudit(db, {
        actorType: "user",
        actorId: user.id,
        actorEmail: user.email,
        action: "user.2fa_failed",
        ip,
      });
      return NextResponse.json(
        { error: "That code is not valid. Check your authenticator and try again.", code: "totp_invalid" },
        { status: 401 },
      );
    }
  }

  await markUserLogin(db, user.id);
  await startUserSession(user.id);
  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    actorEmail: user.email,
    action: "user.login",
    targetType: "user",
    targetId: user.id,
    ip,
  });

  const balanceCents = await userCashBalanceCents(db, user.id);
  return NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, displayName: user.displayName },
    balanceCents,
    // Legacy seeded accounts may be active without a verified-email timestamp.
    ...(user.emailVerifiedAt ? {} : { verificationRequired: true }),
  });
}
