import { NextResponse } from "next/server";
import { apiError, guardApi } from "@/lib/admin-api";
import { verifyPassword } from "@/lib/auth/password";
import { recordAudit } from "@/lib/audit";
import { disableStaffTotp, getStaffPasswordHash } from "@/lib/staff";
import { recordStepUp } from "@/lib/hardening";
import { parseJson, totpDisableSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const parsed = await parseJson(request, totpDisableSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const hash = await getStaffPasswordHash(db, staff.id);
    const valid = hash ? await verifyPassword(parsed.data.password, hash) : false;
    if (!valid) {
      return NextResponse.json({ error: "Password is incorrect." }, { status: 401 });
    }

    await disableStaffTotp(db, staff.id);
    // Password verification above doubles as a fresh re-authentication.
    await recordStepUp(db, { staffId: staff.id, method: "password", ip });
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "staff.2fa_disabled",
      ip,
    });

    return NextResponse.json({ ok: true, totpEnabled: false });
  } catch (error) {
    return apiError(error);
  }
}
