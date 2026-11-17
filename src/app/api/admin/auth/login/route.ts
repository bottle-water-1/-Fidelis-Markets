import { NextResponse } from "next/server";
import { authenticator } from "otplib";
import { getDb } from "@/lib/db";
import { adminLoginSchema, parseJson } from "@/lib/validation";
import { verifyPassword } from "@/lib/auth/password";
import { startAdminSession } from "@/lib/auth/session";
import {
  findStaffByEmail,
  getStaffPasswordHash,
  getStaffTotpSecret,
  markStaffLogin,
} from "@/lib/staff";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const parsed = await parseJson(request, adminLoginSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { email, password, code } = parsed.data;
  const limit = await rateLimit(`admin-login:${ip}:${email}`, 8, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a few minutes." },
      { status: 429 },
    );
  }

  const db = await getDb();
  const staff = await findStaffByEmail(db, email);
  const hash = staff ? await getStaffPasswordHash(db, staff.id) : null;
  const valid = hash ? await verifyPassword(password, hash) : false;

  if (!staff || !valid) {
    await recordAudit(db, {
      actorType: "staff",
      actorEmail: email,
      action: "staff.login_failed",
      ip,
    });
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  if (staff.status !== "active") {
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "staff.login_blocked",
      ip,
      after: { status: staff.status },
    });
    return NextResponse.json(
      { error: "This staff account is disabled. Contact a super admin." },
      { status: 403 },
    );
  }

  if (staff.totpEnabled) {
    if (!code) {
      return NextResponse.json(
        {
          error: "Enter the 6-digit code from your authenticator app.",
          totpRequired: true,
        },
        { status: 401 },
      );
    }
    const secret = await getStaffTotpSecret(db, staff.id);
    const validCode = secret ? authenticator.check(code, secret) : false;
    if (!validCode) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "staff.2fa_failed",
        ip,
      });
      return NextResponse.json(
        { error: "That code is not valid. Check your authenticator and try again.", totpRequired: true },
        { status: 401 },
      );
    }
  }

  await startAdminSession(staff.id);
  await markStaffLogin(db, staff.id);
  await recordAudit(db, {
    actorType: "staff",
    actorId: staff.id,
    actorEmail: staff.email,
    actorRole: staff.role,
    action: "staff.login",
    targetType: "staff",
    targetId: staff.id,
    ip,
  });

  return NextResponse.json({
    ok: true,
    staff: { id: staff.id, email: staff.email, name: staff.name, role: staff.role },
  });
}
