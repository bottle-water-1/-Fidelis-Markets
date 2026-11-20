import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { plans, planSubscriptions } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { SecurityError } from "@/lib/hardening";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";
import { moneyToCents, parseJson } from "@/lib/validation";
import { adminPlanHistorySchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, adminPlanHistorySchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const planRows = await db.select().from(plans).where(eq(plans.id, input.planId)).limit(1);
    const plan = planRows[0];
    if (!plan) throw new SecurityError("not_found", "Plan not found.");

    const principalCents = moneyToCents(input.amount);
    const durationDays = input.durationDays ?? plan.durationDays;
    const roi = Number.parseFloat(plan.roiPct);
    const expectedReturnCents = Number.isFinite(roi)
      ? Math.round(principalCents * (roi / 100))
      : 0;
    const now = new Date();
    const maturesAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    const subscriptionId = crypto.randomUUID();

    await db.insert(planSubscriptions).values({
      id: subscriptionId,
      userId: id,
      planId: plan.id,
      principalCents,
      expectedReturnCents,
      status: input.status,
      startedAt: now,
      maturesAt,
      closedAt: input.status === "matured" ? now : null,
      // Admin-entered history is demonstrative: no cash movement is posted.
      ledgerTransactionId: null,
    });

    await notify(db, {
      userId: id,
      type: "plan",
      title: "Demo plan history added",
      body: `An administrator added a demo plan record for ${plan.name} ($${(principalCents / 100).toFixed(2)}). No real funds were moved.`,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.plan_history_added",
      targetType: "user",
      targetId: id,
      ip,
      after: {
        subscriptionId,
        planId: plan.id,
        planName: plan.name,
        principalCents,
        expectedReturnCents,
        durationDays,
        status: input.status,
        note: input.note || null,
        simulated: true,
      },
    });

    return NextResponse.json(
      { ok: true, subscription: { id: subscriptionId, userId: id, planId: plan.id } },
      { status: 201 },
    );
  } catch (error) {
    return apiError(error);
  }
}
