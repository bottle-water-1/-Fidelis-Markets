import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { KycGateError, requireKycFor } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import { accrueReferralCommission } from "@/lib/referrals";
import { planInvestSchema, moneyToCents, parseJson } from "@/lib/validation";
import { subscribeToPlan, PlanError } from "@/lib/plans";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`plan:subscribe:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, planInvestSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const amountCents = moneyToCents(parsed.data.amount);
  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    await requireKycFor(db, user.id, "plans");

    const id = await subscribeToPlan(db, {
      userId: user.id,
      planId: parsed.data.planId,
      amountCents,
      clearUpgradePlan: true,
    });

    // Commission is best-effort: a referral failure must never roll back or
    // invalidate a confirmed subscription.
    try {
      await accrueReferralCommission(db, {
        refereeId: user.id,
        eventType: "plan_subscription",
        qualifyingCents: amountCents,
        reference: id,
      });
    } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
      console.error("plan referral commission failed", error);
    }

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "plan.subscribed",
      targetType: "plan_subscription",
      targetId: id,
      ip,
      after: { planId: parsed.data.planId, amountCents },
    });

    await notify(db, {
      userId: user.id,
      type: "plan",
      title: "Plan subscription confirmed",
      body: `Your investment of $${(amountCents / 100).toFixed(2)} is now active.`,
    });

    return NextResponse.json({ ok: true, subscriptionId: id }, { status: 201 });
  } catch (error) {
    if (error instanceof KycGateError) {
      return NextResponse.json({ error: error.message, code: "kyc_required" }, { status: 403 });
    }
    if (error instanceof PlanError) {
      const status =
        error.code === "insufficient_funds"
          ? 409
          : error.code === "not_found"
            ? 404
            : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("plan subscribe failed", error);
    return NextResponse.json({ error: "Could not subscribe to plan." }, { status: 500 });
  }
}
