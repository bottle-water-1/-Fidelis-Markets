import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { databaseDriver, getSetting, isDemoMode, listSettings, setSetting } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { settingsBulkSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

const RESERVED_KEYS = new Set(["platform_status"]);

export async function GET(request: Request) {
  const guard = await guardApi("settings.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const [settings, demoMode, platformStatus] = await Promise.all([
      listSettings(db),
      isDemoMode(db),
      getSetting(db, "platform_status"),
    ]);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.settings_viewed",
      targetType: "setting",
      ip,
      after: { count: settings.length },
    });

    return NextResponse.json({
      ok: true,
      settings,
      runtime: {
        demoMode,
        driver: databaseDriver(),
        platformStatus: platformStatus ?? "operational",
      },
    });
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

  const parsed = await parseJson(request, settingsBulkSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const entries = Object.entries(parsed.data.values);
  if (entries.length === 0) {
    return NextResponse.json({ ok: false, error: "Provide at least one setting." }, { status: 400 });
  }
  const reserved = entries.filter(([key]) => RESERVED_KEYS.has(key)).map(([key]) => key);
  if (reserved.length) {
    return NextResponse.json(
      {
        ok: false,
        error: `Use the dedicated status endpoint to change: ${reserved.join(", ")}.`,
      },
      { status: 400 },
    );
  }

  try {
    const before: Record<string, string | null> = {};
    const after: Record<string, string> = {};
    for (const [key, value] of entries) {
      before[key] = await getSetting(db, key);
      await setSetting(db, key, value);
      after[key] = value;
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "settings.bulk_updated",
      targetType: "setting",
      targetId: entries.map(([key]) => key).join(","),
      ip,
      before,
      after,
    });

    return NextResponse.json({ ok: true, updated: entries.map(([key]) => key) });
  } catch (error) {
    return apiError(error);
  }
}
