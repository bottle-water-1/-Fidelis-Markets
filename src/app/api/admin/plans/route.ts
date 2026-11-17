import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { getPlan, listAllPlansAdmin, upsertPlan } from "@/lib/plans";
import { recordAudit } from "@/lib/audit";
import { moneyToCents, parseJson } from "@/lib/validation";
import { planUpsertSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("plans.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 50, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const all = await listAllPlansAdmin(db);
    const plans = all.slice(offset, offset + limit);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.plans_viewed",
      targetType: "plan",
      ip,
      after: { count: plans.length, total: all.length },
    });

    return NextResponse.json({ ok: true, plans, total: all.length, limit, offset });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await guardApi("plans.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, planUpsertSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  const minAmountCents = moneyToCents(input.minAmount);
  const maxAmountCents = moneyToCents(input.maxAmount);
  if (maxAmountCents < minAmountCents) {
    return NextResponse.json(
      { ok: false, error: "Maximum amount must be at least the minimum amount." },
      { status: 400 },
    );
  }

  try {
    const before = input.id ? await getPlan(db, input.id) : null;
    const planInput = {
      ...(input.id ? { id: input.id } : {}),
      category: input.category,
      name: input.name,
      minAmountCents,
      maxAmountCents,
      durationDays: input.durationDays,
      roiPct: input.roiPct,
      payoutCadence: input.payoutCadence,
      bonusCents: moneyToCents(input.bonus),
      description: input.description,
      active: input.active,
    };
    const id = await upsertPlan(db, planInput);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: before ? "plan.updated" : "plan.created",
      targetType: "plan",
      targetId: id,
      ip,
      before: before ?? undefined,
      after: planInput,
    });

    return NextResponse.json(
      { ok: true, id, plan: { ...planInput, id } },
      { status: before ? 200 : 201 },
    );
  } catch (error) {
    return apiError(error);
  }
}
