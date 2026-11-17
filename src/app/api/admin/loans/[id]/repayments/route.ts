import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { listLoanRepayments } from "@/lib/loans";
import { recordAudit } from "@/lib/audit";
import { loanApplications } from "@/db/schema";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guard = await guardApi("loans.review", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { id } = await context.params;

  try {
    const [loan] = await db
      .select({
        id: loanApplications.id,
        userId: loanApplications.userId,
        status: loanApplications.status,
        amountCents: loanApplications.amountCents,
        interestRatePct: loanApplications.interestRatePct,
        durationMonths: loanApplications.durationMonths,
      })
      .from(loanApplications)
      .where(eq(loanApplications.id, id))
      .limit(1);
    if (!loan) {
      return NextResponse.json({ ok: false, error: "Loan application not found." }, { status: 404 });
    }

    const all = await listLoanRepayments(db, id);
    const limit = intParam(new URL(request.url).searchParams.get("limit"), 200, 200);
    const offset = intParam(new URL(request.url).searchParams.get("offset"), 0, 1_000_000);
    const repayments = all.slice(offset, offset + limit);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.loan_repayments_viewed",
      targetType: "loan_application",
      targetId: id,
      ip,
      after: { count: repayments.length },
    });

    return NextResponse.json({
      ok: true,
      loan: {
        id: loan.id,
        status: loan.status,
        amountCents: Number(loan.amountCents),
        interestRatePct: loan.interestRatePct,
        durationMonths: loan.durationMonths,
      },
      repayments,
      total: all.length,
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
