import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { listPlanPayoutsAdmin, PlanError, processPlanPayout } from "@/lib/plans";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";

export const runtime = "nodejs";

const processSchema = z.object({
  payoutId: z.string().trim().min(1),
});

export async function GET(request: Request) {
  const guard = await guardApi("plans.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? "all";
    const limit = intParam(url.searchParams.get("limit"), 50, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const all = await listPlanPayoutsAdmin(db, status);
    const payouts = all.slice(offset, offset + limit);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.plan_payouts_viewed",
      targetType: "plan_payout",
      ip,
      after: { status, count: payouts.length },
    });

    return NextResponse.json({ ok: true, payouts, total: all.length, limit, offset });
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

  const parsed = await parseJson(request, processSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const { payoutId } = parsed.data;

  try {
    const [target] = await queryRows<{ userId: string; amountCents: string | number }>(
      db,
      sql`
        select s.user_id as "userId", p.amount_cents as "amountCents"
        from plan_payouts p
        inner join plan_subscriptions s on s.id = p.subscription_id
        where p.id = ${payoutId}
        limit 1
      `,
    );
    if (!target) {
      return NextResponse.json({ ok: false, error: "Payout not found." }, { status: 404 });
    }

    await processPlanPayout(db, payoutId, staff.id);

    await notify(db, {
      userId: target.userId,
      type: "plan",
      title: "Investment payout processed",
      body: `Your plan payout of $${(Number(target.amountCents) / 100).toFixed(2)} has been credited to your account.`,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "plan.payout_processed",
      targetType: "plan_payout",
      targetId: payoutId,
      ip,
      after: { userId: target.userId, amountCents: Number(target.amountCents) },
    });

    return NextResponse.json({ ok: true, payoutId });
  } catch (error) {
    if (error instanceof PlanError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
