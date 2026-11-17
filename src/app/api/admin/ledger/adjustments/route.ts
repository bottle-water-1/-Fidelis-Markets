import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import {
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";
import { requestApproval } from "@/lib/hardening";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { ledgerAdjustmentSchema } from "@/lib/validation-extended";
import { SecurityError } from "@/lib/hardening";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const guard = await guardApi("ledger.adjust", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, ledgerAdjustmentSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;

  try {
    const user = await findUserById(db, input.userId);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const amountCents = Math.round(input.amount * 100);
    const beforeCents = await userCashBalanceCents(db, input.userId);
    const idempotencyKey = input.idempotencyKey ?? `adj:${crypto.randomUUID()}`;
    const reference = `ADJ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const approval = await requestApproval(db, {
      kind: "ledger.adjust",
      targetType: "user",
      targetId: input.userId,
      makerId: staff.id,
      makerRole: staff.role,
      permission: "ledger.adjust",
      payload: {
        userId: input.userId,
        direction: input.direction,
        amountCents,
        reason: input.reason,
        idempotencyKey,
        reference,
      },
    });

    if (approval.requiresApproval) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "admin.ledger_adjustment_requested",
        targetType: "user",
        targetId: input.userId,
        ip,
        before: { balanceCents: beforeCents },
        after: {
          amountCents,
          direction: input.direction,
          reason: input.reason,
          reference,
          approvalId: approval.id,
        },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    const result = await db.transaction(async (tx) => {
      const cash = await ensureUserAccount(tx, input.userId, "cash");
      const clearing = await ensurePlatformAccount(tx, "clearing");
      return postTransaction(tx, {
        type: "admin_adjustment",
        idempotencyKey,
        reference,
        memo: input.reason,
        createdBy: staff.id,
        entries:
          input.direction === "credit"
            ? [
                { accountId: clearing, direction: "debit", amountCents },
                { accountId: cash, direction: "credit", amountCents },
              ]
            : [
                { accountId: cash, direction: "debit", amountCents },
                { accountId: clearing, direction: "credit", amountCents },
              ],
      });
    });

    const afterCents = await userCashBalanceCents(db, input.userId);
    await notify(db, {
      userId: input.userId,
      type: "security",
      title: "Account balance adjusted",
      body: `An administrator applied a ${input.direction} adjustment of $${(amountCents / 100).toFixed(2)} to your account.`,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.ledger_adjusted",
      targetType: "user",
      targetId: input.userId,
      ip,
      before: { balanceCents: beforeCents },
      after: {
        balanceCents: afterCents,
        amountCents,
        direction: input.direction,
        reference,
        transactionId: result.id,
        duplicate: result.duplicate,
      },
    });

    return NextResponse.json({
      ok: true,
      transactionId: result.id,
      duplicate: result.duplicate,
    });
  } catch (error) {
    return apiError(error);
  }
}
