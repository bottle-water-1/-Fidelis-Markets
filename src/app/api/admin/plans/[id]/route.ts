import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { getPlan, upsertPlan } from "@/lib/plans";
import { recordAudit } from "@/lib/audit";
import { moneyToCents, parseJson } from "@/lib/validation";
import { planUpsertSchema } from "@/lib/validation-extended";
import { plans } from "@/db/schema";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guard = await guardApi("plans.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  try {
    const plan = await getPlan(db, id);
    if (!plan) {
      return NextResponse.json({ ok: false, error: "Plan not found." }, { status: 404 });
    }
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.plan_viewed",
      targetType: "plan",
      targetId: id,
      ip,
    });
    return NextResponse.json({ ok: true, plan });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const guard = await guardApi("plans.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, planUpsertSchema.partial());
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const patch = parsed.data;

  try {
    const current = await getPlan(db, id);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Plan not found." }, { status: 404 });
    }

    const minAmountCents =
      patch.minAmount !== undefined ? moneyToCents(patch.minAmount) : current.minAmountCents;
    const maxAmountCents =
      patch.maxAmount !== undefined ? moneyToCents(patch.maxAmount) : current.maxAmountCents;
    if (maxAmountCents < minAmountCents) {
      return NextResponse.json(
        { ok: false, error: "Maximum amount must be at least the minimum amount." },
        { status: 400 },
      );
    }

    const next = {
      id,
      category: patch.category ?? current.category,
      name: patch.name ?? current.name,
      minAmountCents,
      maxAmountCents,
      durationDays: patch.durationDays ?? current.durationDays,
      roiPct: patch.roiPct ?? current.roiPct,
      payoutCadence: patch.payoutCadence ?? current.payoutCadence,
      bonusCents: patch.bonus !== undefined ? moneyToCents(patch.bonus) : current.bonusCents,
      description: patch.description ?? current.description ?? "",
      active: patch.active ?? current.active,
    };

    await upsertPlan(db, next);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "plan.updated",
      targetType: "plan",
      targetId: id,
      ip,
      before: current,
      after: next,
    });

    return NextResponse.json({ ok: true, plan: next });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const guard = await guardApi("plans.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  try {
    const current = await getPlan(db, id);
    if (!current) {
      return NextResponse.json({ ok: false, error: "Plan not found." }, { status: 404 });
    }

    const [countRow] = await queryRows<{ count: string | number }>(
      db,
      sql`select count(*)::int as count from plan_subscriptions where plan_id = ${id}`,
    );
    const subscriptions = Number(countRow?.count ?? 0);

    // Plans with history are never hard-deleted: deactivation preserves audit
    // and client subscription integrity.
    await db.update(plans).set({ active: false }).where(eq(plans.id, id));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "plan.deactivated",
      targetType: "plan",
      targetId: id,
      ip,
      before: { active: current.active, subscriptions },
      after: { active: false, subscriptions },
    });

    return NextResponse.json({ ok: true, deactivated: true, subscriptions });
  } catch (error) {
    return apiError(error);
  }
}
