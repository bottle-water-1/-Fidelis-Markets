import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { KycGateError, requireKycFor } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import { loanApplicationSchema, moneyToCents, parseJson } from "@/lib/validation";
import { createLoanApplication, listUserLoans } from "@/lib/loans";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    const loans = await listUserLoans(db, user.id);
    return NextResponse.json({ ok: true, loans });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("loans read failed", error);
    return NextResponse.json({ error: "Could not load your applications." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`loan:apply:${user.id}`, 5, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, loanApplicationSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    await requireKycFor(db, user.id, "loans");

    const id = await createLoanApplication(db, {
      userId: user.id,
      amountCents: moneyToCents(parsed.data.amount),
      durationMonths: parsed.data.durationMonths,
      facilityType: parsed.data.facilityType,
      monthlyIncomeCents: moneyToCents(parsed.data.monthlyIncome),
      purpose: parsed.data.purpose,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "loan.applied",
      targetType: "loan_application",
      targetId: id,
      ip,
    });

    await notify(db, {
      userId: user.id,
      type: "loan",
      title: "Loan application received",
      body: `Your application for $${(parsed.data.amount).toFixed(2)} is pending review.`,
    });

    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof KycGateError) {
      return NextResponse.json({ error: error.message, code: "kyc_required" }, { status: 403 });
    }
    console.error("loan application failed", error);
    return NextResponse.json({ error: "Could not submit your loan application." }, { status: 500 });
  }
}
