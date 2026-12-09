import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { disburseLoan } from "@/lib/loans";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { loanDisburseSchema } from "@/lib/validation-extended";
import { loanApplications } from "@/db/schema";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("loans.review", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, loanDisburseSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  try {
    const [loan] = await db
      .select({
        id: loanApplications.id,
        userId: loanApplications.userId,
        amountCents: loanApplications.amountCents,
        status: loanApplications.status,
      })
      .from(loanApplications)
      .where(eq(loanApplications.id, id))
      .limit(1);
    if (!loan) {
      return NextResponse.json({ ok: false, error: "Loan application not found." }, { status: 404 });
    }

    await disburseLoan(db, {
      id,
      actorId: staff.id,
      ...(parsed.data.interestRatePct !== undefined
        ? { interestRatePct: parsed.data.interestRatePct }
        : {}),
      notes: parsed.data.notes,
    });

    const u = await findUserById(db, loan.userId);
    await notify(db, {
      userId: loan.userId,
      type: "loan",
      title: "Loan disbursed",
      body: `Your loan of $${(Number(loan.amountCents) / 100).toFixed(2)} has been disbursed. View your repayment schedule in your account.`,
    }, u?.email ? {
      email: {
        to: u.email,
        subject: "Loan disbursed",
        text: `Your loan of $${(Number(loan.amountCents) / 100).toFixed(2)} has been disbursed. Sign in to Fidelis Markets to view your repayment schedule.`,
      },
    } : {});

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "loan.disbursed",
      targetType: "loan_application",
      targetId: id,
      ip,
      before: { status: loan.status, amountCents: Number(loan.amountCents) },
      after: {
        status: "disbursed",
        interestRatePct: parsed.data.interestRatePct ?? null,
        notes: parsed.data.notes,
      },
    });

    return NextResponse.json({ ok: true, id, status: "disbursed" });
  } catch (error) {
    if (error instanceof Error && /not found|only approved|already/i.test(error.message)) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    return apiError(error);
  }
}
