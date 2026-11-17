import { NextResponse } from "next/server";
import { authenticator } from "otplib";
import { getDb } from "@/lib/db";
import { getSessionStaff } from "@/lib/auth/session";
import { enableStaffTotp, getStaffTotpSecret } from "@/lib/staff";
import { parseJson, totpEnableSchema } from "@/lib/validation";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const parsed = await parseJson(request, totpEnableSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = await getDb();
  const secret = await getStaffTotpSecret(db, staff.id);
  if (!secret) {
    return NextResponse.json(
      { error: "Start two-factor setup first to generate a secret." },
      { status: 409 },
    );
  }

  if (!authenticator.check(parsed.data.code, secret)) {
    return NextResponse.json(
      { error: "That code did not match. Make sure your device clock is accurate." },
      { status: 401 },
    );
  }

  await enableStaffTotp(db, staff.id);
  await recordAudit(db, {
    actorType: "staff",
    actorId: staff.id,
    actorEmail: staff.email,
    actorRole: staff.role,
    action: "staff.2fa_enabled",
    ip: clientIp(request),
  });

  return NextResponse.json({ ok: true, totpEnabled: true });
}
