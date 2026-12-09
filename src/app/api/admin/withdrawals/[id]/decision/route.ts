import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { requestApproval } from "@/lib/hardening";
import { parseJson, reviewDecisionSchema } from "@/lib/validation";
import { WithdrawalError, getWithdrawalRequest, reviewWithdrawalRequest } from "@/lib/withdrawals";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardApi("withdrawals.review", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, reviewDecisionSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const before = await getWithdrawalRequest(db, id);
    if (!before) throw new WithdrawalError("not_found", "Withdrawal request not found.");

    const approval = await requestApproval(db, {
      kind: "withdrawal.approve",
      targetType: "withdrawal_request",
      targetId: id,
      makerId: staff.id,
      makerRole: staff.role,
      permission: "withdrawals.review",
      payload: {
        decision: parsed.data.decision,
        reason: parsed.data.reason,
        amountCents: before.amountCents,
        reference: before.reference,
      },
    });

    if (approval.requiresApproval) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "withdrawal.approval_requested",
        targetType: "withdrawal_request",
        targetId: id,
        ip,
        before: { status: before.status },
        after: { decision: parsed.data.decision, approvalId: approval.id },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    const withdrawal = await reviewWithdrawalRequest(db, {
      requestId: id,
      reviewerId: staff.id,
      decision: parsed.data.decision,
      reason: parsed.data.reason || null,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: `withdrawal.${parsed.data.decision}`,
      targetType: "withdrawal_request",
      targetId: id,
      ip,
      before: { status: before.status },
      after: {
        status: withdrawal.status,
        amountCents: withdrawal.amountCents,
        settleTransactionId: withdrawal.settleTransactionId,
      },
    });

    try {
      const user = await findUserById(db, withdrawal.userId);
      if (user?.email) {
        const approved = parsed.data.decision === "approved";
        const amount = (withdrawal.amountCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
        await notify(db, {
          userId: withdrawal.userId,
          type: "withdrawal",
          title: approved ? "Withdrawal approved" : "Withdrawal rejected",
          body: approved
            ? `Your withdrawal ${withdrawal.reference} for ${amount} was approved and is being processed.`
            : `Your withdrawal ${withdrawal.reference} for ${amount} was rejected.${parsed.data.reason ? " Reason: " + parsed.data.reason : ""}`,
        }, {
          email: {
            to: user.email,
            subject: approved ? "Withdrawal approved" : "Withdrawal update",
            text: approved
              ? `Your withdrawal ${withdrawal.reference} for ${amount} has been approved and is being processed.`
              : `Your withdrawal ${withdrawal.reference} for ${amount} was not approved.${parsed.data.reason ? "\n\nReason: " + parsed.data.reason : ""}\n\nIf you need help, contact support.`,
          },
        });
      }
    } catch {
      // best-effort
    }

    return NextResponse.json({ ok: true, withdrawal });
  } catch (error) {
    if (error instanceof WithdrawalError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
