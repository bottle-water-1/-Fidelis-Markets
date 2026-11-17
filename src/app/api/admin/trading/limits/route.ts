import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { getSetting, setSetting } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";

export const runtime = "nodejs";

const KEYS = {
  maxLeverage: "demo_max_leverage",
  maxTradeCents: "demo_max_trade_cents",
  startingBalanceCents: "demo_starting_balance_cents",
} as const;

const DEFAULTS = {
  maxLeverage: "10",
  maxTradeCents: "2500000",
  startingBalanceCents: "10000000",
} as const;

const limitsSchema = z
  .object({
    maxLeverage: z.coerce.number().int().min(1).max(100).optional(),
    maxTradeCents: z.coerce.number().int().min(100).max(100_000_000).optional(),
    startingBalanceCents: z.coerce.number().int().min(1000).max(1_000_000_000_000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one limit to update",
  });

async function readLimits(db: Parameters<typeof getSetting>[0]) {
  const [maxLeverage, maxTradeCents, startingBalanceCents] = await Promise.all([
    getSetting(db, KEYS.maxLeverage),
    getSetting(db, KEYS.maxTradeCents),
    getSetting(db, KEYS.startingBalanceCents),
  ]);
  return {
    maxLeverage: Number(maxLeverage ?? DEFAULTS.maxLeverage),
    maxTradeCents: Number(maxTradeCents ?? DEFAULTS.maxTradeCents),
    startingBalanceCents: Number(startingBalanceCents ?? DEFAULTS.startingBalanceCents),
  };
}

export async function GET(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const limits = await readLimits(db);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.trading_limits_viewed",
      targetType: "setting",
      targetId: "demo_trading_limits",
      ip,
    });
    return NextResponse.json({ ok: true, limits });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, limitsSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  try {
    const before = await readLimits(db);
    const after = { ...before, ...parsed.data };

    if (after.maxTradeCents > after.startingBalanceCents) {
      return NextResponse.json(
        { ok: false, error: "Maximum trade amount cannot exceed the starting balance." },
        { status: 400 },
      );
    }

    for (const [name, key] of Object.entries(KEYS)) {
      if (parsed.data[name as keyof typeof parsed.data] !== undefined) {
        await setSetting(db, key, String(after[name as keyof typeof after]));
      }
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "trading.limits_updated",
      targetType: "setting",
      targetId: "demo_trading_limits",
      ip,
      before,
      after,
    });

    return NextResponse.json({ ok: true, limits: after });
  } catch (error) {
    return apiError(error);
  }
}
