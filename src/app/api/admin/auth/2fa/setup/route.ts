import { NextResponse } from "next/server";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import { getDb } from "@/lib/db";
import { getSessionStaff } from "@/lib/auth/session";
import { getStaffPasswordHash, getStaffTotpSecret, setStaffTotpSecret } from "@/lib/staff";
import { verifyPassword } from "@/lib/auth/password";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";
import { BRAND } from "@/lib/brand";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (staff.totpEnabled) {
    return NextResponse.json({ error: "Two-factor authentication is already enabled." }, { status: 409 });
  }

  const db = await getDb();
  // Reuse a pending secret so repeated setup reloads show the same QR code.
  const existing = await getStaffTotpSecret(db, staff.id);
  const secret = existing ?? authenticator.generateSecret();

  if (!existing) await setStaffTotpSecret(db, staff.id, secret);

  const otpauth = authenticator.keyuri(staff.email, BRAND.name, secret);
  const qrDataUrl = await QRCode.toDataURL(otpauth, {
    margin: 1,
    width: 260,
    color: { dark: "#04060c", light: "#eaf0fa" },
  });

  await recordAudit(db, {
    actorType: "staff",
    actorId: staff.id,
    actorEmail: staff.email,
    actorRole: staff.role,
    action: "staff.2fa_setup_started",
    ip: clientIp(request),
  });

  return NextResponse.json({ ok: true, secret, otpauth, qrDataUrl });
}

export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: { password?: string } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const db = await getDb();
  const hash = await getStaffPasswordHash(db, staff.id);
  const valid = hash && typeof body.password === "string" ? await verifyPassword(body.password, hash) : false;
  if (!valid) {
    return NextResponse.json({ error: "Password is incorrect." }, { status: 401 });
  }

  await setStaffTotpSecret(db, staff.id, null);
  await recordAudit(db, {
    actorType: "staff",
    actorId: staff.id,
    actorEmail: staff.email,
    actorRole: staff.role,
    action: "staff.2fa_setup_cancelled",
    ip: clientIp(request),
  });
  return NextResponse.json({ ok: true });
}
