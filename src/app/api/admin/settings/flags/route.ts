import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { getSetting, setSetting } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";

export const runtime = "nodejs";

const FLAG_KEYS = [
  "dual_control_enabled",
  "step_up_required",
  "require_staff_totp",
  "maintenance_mode",
  "kyc_required_for_withdrawals",
  "kyc_required_for_plans",
  "kyc_required_for_loans",
  "kyc_required_for_trading",
  "kyc_required_for_copy",
  "kyc_required_for_bots",
] as const;

const FLAG_SET = new Set<string>(FLAG_KEYS);

const flagsSchema = z
  .record(z.string().trim().min(1).max(100), z.boolean())
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one flag",
  })
  .refine(
    (value) => Object.keys(value).every((key) => FLAG_SET.has(key)),
    { message: "Unknown or disallowed feature flag" },
  );

async function readFlags(db: Parameters<typeof getSetting>[0]) {
  const values = await Promise.all(FLAG_KEYS.map((key) => getSetting(db, key)));
  return Object.fromEntries(
    FLAG_KEYS.map((key, index) => [key, values[index] !== "false"]),
  ) as Record<(typeof FLAG_KEYS)[number], boolean>;
}

export async function GET(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const flags = await readFlags(db);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.flags_viewed",
      targetType: "setting",
      targetId: "feature_flags",
      ip,
    });
    return NextResponse.json({ ok: true, flags });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, flagsSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const patch = parsed.data;

  try {
    const before = await readFlags(db);
    for (const [key, value] of Object.entries(patch)) {
      await setSetting(db, key, value ? "true" : "false");
    }
    const after = { ...before, ...patch };

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "settings.flags_updated",
      targetType: "setting",
      targetId: Object.keys(patch).join(","),
      ip,
      before,
      after: patch,
    });

    return NextResponse.json({ ok: true, flags: after });
  } catch (error) {
    return apiError(error);
  }
}
