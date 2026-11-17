import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { can } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { canExposeDemoSecrets } from "@/lib/demo-mode";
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

  if (!(await canExposeDemoSecrets(db))) {
    return NextResponse.json(
      { error: "Verification codes are delivered to the customer through the configured channel." },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  try {
    const stepUp = await enforceStepUp(db, staff.id);
    if (stepUp) return stepUp;

    const limit = await rateLimit(`admin-withdrawal-code:${staff.id}:${id}`, 10, 10 * 60 * 1000, db);
    if (!limit.ok) {
      return NextResponse.json(
        { error: "Too many code requests for this withdrawal. Please wait a few minutes." },
        { status: 429 },
      );
    }

    const result = await issueWithdrawalCode(db, id);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "withdrawal.code_issued",
      targetType: "withdrawal_request",
      targetId: id,
      ip,
    });

    // Only reachable in the explicit demo sink; live mode is blocked above.
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof WithdrawalError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
