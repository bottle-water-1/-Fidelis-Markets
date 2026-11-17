import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { listAdminSessions, revokeSessionById } from "@/lib/hardening";
import { parseJson } from "@/lib/validation";

export const runtime = "nodejs";

const revokeSchema = z.object({ id: z.string().trim().min(1) });

export async function GET(request: Request) {
  const guard = await guardApi("audit.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  try {
    const sessions = await listAdminSessions(db);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.sessions_listed",
      ip,
      after: { count: sessions.length },
    });
    return NextResponse.json({ ok: true, sessions, total: sessions.length });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, revokeSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    await revokeSessionById(db, parsed.data.id);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.session_revoked",
      targetType: "session",
      targetId: parsed.data.id,
      ip,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
