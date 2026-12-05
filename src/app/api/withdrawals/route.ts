import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { canExposeDemoSecrets } from "@/lib/demo-mode";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { KycGateError, requireKycFor } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import {
  assertPlatformOperational,
  PlatformStatusError,
} from "@/lib/platform-status";
import { moneyToCents, parseJson } from "@/lib/validation";
import { withdrawalWithCodeSchema } from "@/lib/validation-extended";
import { settleExpiredTrades } from "@/lib/demo-trading";
import {
  UserControlGateError,
  assertWithdrawalAllowed,
  assertWithdrawalCodeAllowed,
  assertWithdrawalTradesAllowed,
  completedDemoTradeCount,
  getUserControls,
} from "@/lib/user-controls";
import { WithdrawalError, createWithdrawalRequest, listUserWithdrawals } from "@/lib/withdrawals";

export const runtime = "nodejs";

const DEMO_CODE_HINT = "Contact support to obtain your verification code";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const db = await getDb();
  const withdrawals = await listUserWithdrawals(db, user.id, 50);
  return NextResponse.json({ ok: true, withdrawals });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`withdrawal:create:${user.id}`, 8, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, withdrawalWithCodeSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    await requireKycFor(db, user.id, "withdrawals");

    await settleExpiredTrades(db, user.id);
    const controls = await getUserControls(db, user.id);
    assertWithdrawalAllowed(controls);
    assertWithdrawalTradesAllowed(controls, await completedDemoTradeCount(db, user.id));
    await assertWithdrawalCodeAllowed(db, controls, parsed.data.code);

    const result = await createWithdrawalRequest(db, {
      userId: user.id,
      method: parsed.data.method,
      amountCents: moneyToCents(parsed.data.amount),
      destination: parsed.data.destination,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "withdrawal.requested",
      targetType: "withdrawal_request",
      targetId: result.request.id,
      ip,
      after: {
        reference: result.request.reference,
        amountCents: result.request.amountCents,
        method: result.request.method,
        status: result.request.status,
      },
    });

    await notify(db, {
      userId: user.id,
      type: "withdrawal",
      title: "Withdrawal requested",
      body: `Your withdrawal of $${(result.request.amountCents / 100).toFixed(2)} has been submitted and awaits code verification.`,
    });

    // The verification code stays hashed in the database. A hint is only
    // included in the explicit demo sink; live mode never returns code data.
    const demoHint = (await canExposeDemoSecrets(db)) ? DEMO_CODE_HINT : undefined;
    return NextResponse.json(
      {
        ok: true,
        request: result.request,
        withdrawal: result.request,
        ...(demoHint ? { demoCodeHint: demoHint } : {}),
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    if (error instanceof KycGateError) {
      return NextResponse.json({ error: error.message, code: "kyc_required" }, { status: 403 });
    }
    if (error instanceof UserControlGateError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: 403 });
    }
    if (error instanceof WithdrawalError) {
      const status = error.code === "insufficient_funds" ? 409 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("withdrawal create failed", error);
    return NextResponse.json({ error: "Could not create withdrawal request." }, { status: 500 });
  }
}
