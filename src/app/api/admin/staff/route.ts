import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { createStaff, findStaffByEmail } from "@/lib/staff";
import { requestApproval } from "@/lib/hardening";
import { createStaffSchema, parseJson } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const guard = await guardApi("staff.manage", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, createStaffSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const existing = await findStaffByEmail(db, parsed.data.email);
    if (existing) {
      return NextResponse.json(
        { error: "A staff account with this email already exists." },
        { status: 409 },
      );
    }

    // Hash before queuing so no plaintext password is persisted in the approval payload.
    const passwordHash = await hashPassword(parsed.data.password);
    const targetId = crypto.randomUUID();
    const approval = await requestApproval(db, {
      kind: "user.status",
      targetType: "staff",
      targetId,
      makerId: staff.id,
      makerRole: staff.role,
      permission: "staff.manage",
      payload: {
        mode: "create_staff",
        email: parsed.data.email,
        name: parsed.data.name,
        role: parsed.data.role,
        passwordHash,
      },
    });

    if (approval.requiresApproval) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "staff.approval_requested",
        targetType: "staff",
        targetId,
        ip,
        after: { email: parsed.data.email, role: parsed.data.role, approvalId: approval.id },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    const created = await createStaff(db, {
      email: parsed.data.email,
      name: parsed.data.name,
      role: parsed.data.role,
      passwordHash,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "staff.created",
      targetType: "staff",
      targetId: created.id,
      ip,
      after: { email: created.email, name: created.name, role: created.role },
    });

    return NextResponse.json({ ok: true, staff: created });
  } catch (error) {
    return apiError(error);
  }
}
