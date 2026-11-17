import { NextResponse } from "next/server";
import { z } from "zod";
import { getSetting, setSetting } from "@/lib/db";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { requestApproval } from "@/lib/hardening";

export const runtime = "nodejs";

const schema = z.object({
  status: z.enum(["operational", "degraded", "maintenance"]),
});

export async function POST(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a valid platform status." }, { status: 400 });
  }

  try {
    const before = await getSetting(db, "platform_status");
    const approval = await requestApproval(db, {
      kind: "user.status",
      targetType: "setting",
      targetId: "platform_status",
      makerId: staff.id,
      makerRole: staff.role,
      permission: "settings.manage",
      payload: { mode: "platform_status", status: parsed.data.status },
    });

    if (approval.requiresApproval) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "settings.approval_requested",
        targetType: "setting",
        targetId: "platform_status",
        ip,
        before: { status: before ?? null },
        after: { status: parsed.data.status, approvalId: approval.id },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    await setSetting(db, "platform_status", parsed.data.status);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "settings.platform_status_changed",
      targetType: "setting",
      targetId: "platform_status",
      ip,
      before: { status: before ?? null },
      after: { status: parsed.data.status },
    });

    return NextResponse.json({ ok: true, status: parsed.data.status });
  } catch (error) {
    return apiError(error);
  }
}
