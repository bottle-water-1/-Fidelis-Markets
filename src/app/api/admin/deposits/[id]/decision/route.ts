import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { requestApproval } from "@/lib/hardening";
import { parseJson, reviewDecisionSchema } from "@/lib/validation";
import { DepositError, getDepositRequest, reviewDepositRequest } from "@/lib/deposits";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardApi("deposits.review", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, reviewDecisionSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const before = await getDepositRequest(db, id);
    if (!before) throw new DepositError("not_found", "Deposit request not found.");

    const approval = await requestApproval(db, {
      kind: "deposit.approve",
      targetType: "deposit_request",
      targetId: id,
      makerId: staff.id,
      makerRole: staff.role,
      permission: "deposits.review",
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
        action: "deposit.approval_requested",
        targetType: "deposit_request",
        targetId: id,
        ip,
        before: { status: before.status },
        after: { decision: parsed.data.decision, approvalId: approval.id },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    const deposit = await reviewDepositRequest(db, {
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
      action: `deposit.${parsed.data.decision}`,
      targetType: "deposit_request",
      targetId: id,
      ip,
      before: { status: before.status },
      after: {
        status: deposit.status,
        amountCents: deposit.amountCents,
        ledgerTransactionId: deposit.ledgerTransactionId,
      },
    });

    try {
      const user = await findUserById(db, deposit.userId);
      if (user?.email) {
        const approved = parsed.data.decision === "approved";
        const amount = (deposit.amountCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
        await notify(db, {
          userId: deposit.userId,
          type: "deposit",
          title: approved ? "Deposit approved" : "Deposit rejected",
          body: approved
            ? `Your deposit ${deposit.reference} for ${amount} was approved and credited to your account.`
            : `Your deposit ${deposit.reference} for ${amount} was rejected.${parsed.data.reason ? " Reason: " + parsed.data.reason : ""}`,
        }, {
          email: {
            to: user.email,
            subject: approved ? "Deposit approved" : "Deposit update",
            text: approved
              ? `Your deposit ${deposit.reference} for ${amount} has been approved and credited to your Fidelis Markets account.`
              : `Your deposit ${deposit.reference} for ${amount} was not approved.${parsed.data.reason ? "\n\nReason: " + parsed.data.reason : ""}\n\nIf you need help, contact support.`,
          },
        });
      }
    } catch {
      // best-effort
    }

    return NextResponse.json({ ok: true, deposit });
  } catch (error) {
    if (error instanceof DepositError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
