import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { can } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { rateLimit } from "@/lib/rate-limit";
import { WithdrawalError, issueWithdrawalCode } from "@/lib/withdrawals";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;
  // Support and finance can assist with withdrawal verification codes.
  if (!can(staff.role, "withdrawals.review") && !can(staff.role, "tickets.manage")) {
    return NextResponse.json({ error: "You do not have permission to issue codes." }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const stepUp = await enforceStepUp(db, staff.id);
    if (stepUp) return stepUp;

    // Abuse cap: a single operator cannot issue unlimited codes.
    const limit = await rateLimit(`admin:issue-code:${staff.id}:${ip}`, 10, 10 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { error: "Too many code requests. Please wait before trying again." },
        { status: 429 },
      );
    }

    const result = await issueWithdrawalCode(db, id);
    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, result.request.userId)).limit(1);

    await notify(db, {
      userId: result.request.userId,
      type: "withdrawal",
      title: "Withdrawal verification code",
      body: `Your verification code for withdrawal ${result.request.reference} is ${result.code}. Enter this code to confirm your withdrawal.`,
    }, {
      email: owner?.email ? {
        to: owner.email,
        subject: "Your withdrawal verification code",
        text: `Your Fidelis Markets withdrawal verification code is: ${result.code}\n\nReference: ${result.request.reference}\nAmount: $${(result.request.amountCents / 100).toFixed(2)}\n\nEnter this code in your dashboard to confirm the withdrawal. If you did not request this, contact support immediately.`,
      } : false,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "withdrawal.code_issued",
      targetType: "withdrawal_request",
      targetId: id,
      ip,
      after: { reference: result.request.reference, codeIssued: true, delivered: "email+notification" },
    });

    // Never return the code to the admin/client response.
    return NextResponse.json({
      ok: true,
      request: result.request,
      delivered: true,
      message: "Verification code sent to the user's email and notifications.",
    });
  } catch (error) {
    if (error instanceof WithdrawalError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
