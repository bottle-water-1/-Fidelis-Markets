import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { rateLimit } from "@/lib/rate-limit";
import { findUserById } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { cancelWithdrawalSchema } from "@/lib/validation-extended";
import {
  WithdrawalError,
  cancelWithdrawalByStaff,
  getWithdrawalRequest,
} from "@/lib/withdrawals";

export const runtime = "nodejs";

/**
 * Cancels a withdrawal and refunds the held funds.
 *
 * Deliberately available before a verification code is issued as well as while
 * the request is pending review: staff need a way to stop a payout without
 * waiting on the client.
 */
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
  const parsed = await parseJson(request, cancelWithdrawalSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const limit = await rateLimit(`admin:withdrawal-cancel:${staff.id}:${id}`, 12, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many cancellation attempts. Please wait before trying again." },
      { status: 429 },
    );
  }

  try {
    const before = await getWithdrawalRequest(db, id);
    if (!before) throw new WithdrawalError("not_found", "Withdrawal request not found.");

    const withdrawal = await cancelWithdrawalByStaff(db, {
      requestId: id,
      reviewerId: staff.id,
      reason: parsed.data.reason || null,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "withdrawal.cancelled",
      targetType: "withdrawal_request",
      targetId: id,
      ip,
      before: { status: before.status },
      after: { status: withdrawal.status, reason: withdrawal.decisionReason },
    });

    try {
      const user = await findUserById(db, withdrawal.userId);
      if (user?.email) {
        const amount = (withdrawal.amountCents / 100).toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
        });
        await notify(
          db,
          {
            userId: withdrawal.userId,
            type: "withdrawal",
            title: "Withdrawal cancelled",
            body: `Your withdrawal ${withdrawal.reference} for ${amount} was cancelled and the held amount was returned to your balance.${withdrawal.decisionReason ? " Note: " + withdrawal.decisionReason : ""}`,
          },
          {
            email: {
              to: user.email,
              subject: "Withdrawal cancelled",
              text: `Your withdrawal ${withdrawal.reference} for ${amount} was cancelled by our team and the held amount was returned to your available balance.${withdrawal.decisionReason ? "\n\nNote: " + withdrawal.decisionReason : ""}`,
            },
          },
        );
      }
    } catch {
      // Best-effort notification: the ledger action is already committed.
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
