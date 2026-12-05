import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { setViewAsCookie } from "@/lib/auth/session";
import {
  activeImpersonation,
  endImpersonation,
  IMPERSONATION_COOKIE,
  SecurityError,
  startImpersonation,
} from "@/lib/hardening";
import { findUserById } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { impersonateSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, impersonateSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const user = await findUserById(db, parsed.data.userId);
    if (!user) throw new SecurityError("not_found", "User not found.");
    if (user.status === "suspended" || user.status === "closed") {
      return NextResponse.json(
        { ok: false, error: "This account is not available for a view-as session." },
        { status: 403 },
      );
    }

    const id = await startImpersonation(db, {
      staffId: staff.id,
      userId: user.id,
      reason: parsed.data.reason,
      ip,
    });
    await setViewAsCookie(id);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.impersonation_started",
      targetType: "user",
      targetId: user.id,
      ip,
      after: { eventId: id, reason: parsed.data.reason, email: user.email },
    });

    return NextResponse.json({
      ok: true,
      id,
      user: { id: user.id, email: user.email, displayName: user.displayName },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { db } = guard;

  try {
    const eventId = (await cookies()).get(IMPERSONATION_COOKIE)?.value;
    const active = eventId ? await activeImpersonation(db, eventId) : null;
    return NextResponse.json({ ok: true, active });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  try {
    const eventId = (await cookies()).get(IMPERSONATION_COOKIE)?.value;
    let ended = false;
    let targetId: string | null = null;

    if (eventId) {
      const active = await activeImpersonation(db, eventId);
      targetId = active?.userId ?? null;
      ended = await endImpersonation(db, { eventId, staffId: staff.id });
    }
    await setViewAsCookie(null);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.impersonation_ended",
      targetType: targetId ? "user" : null,
      targetId,
      ip,
      after: { ended },
    });

    return NextResponse.json({ ok: true, ended });
  } catch (error) {
    return apiError(error);
  }
}
