import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { loanApplications } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { parseJson, reviewDecisionSchema } from "@/lib/validation";
import { reviewLoan } from "@/lib/loans";
import { requestApproval } from "@/lib/hardening";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await guardApi("loans.review", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await ctx.params;
  const parsed = await parseJson(request, reviewDecisionSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const [loan] = await db
      .select({ id: loanApplications.id })
      .from(loanApplications)
      .where(eq(loanApplications.id, id))
      .limit(1);
    if (!loan) return NextResponse.json({ error: "Loan application not found." }, { status: 404 });

    const approval = await requestApproval(db, {
      kind: "loan.disburse",
      targetType: "loan_application",
      targetId: id,
      makerId: staff.id,
      makerRole: staff.role,
      permission: "loans.review",
      payload: {
        mode: "review",
        decision: parsed.data.decision,
        reason: parsed.data.reason,
      },
    });

    if (approval.requiresApproval) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "loan.approval_requested",
        targetType: "loan_application",
        targetId: id,
        ip,
        after: { decision: parsed.data.decision, approvalId: approval.id },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    await reviewLoan(db, {
      id,
      reviewerId: staff.id,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
    });
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: `loan.${parsed.data.decision}`,
      targetType: "loan_application",
      targetId: id,
      ip,
      after: { decision: parsed.data.decision },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiError(error);
  }
}
