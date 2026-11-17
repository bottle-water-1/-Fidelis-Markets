import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ledgerTransactions } from "@/db/schema";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { requestApproval, SecurityError } from "@/lib/hardening";
import { reverseTransaction } from "@/lib/ledger";
import { parseJson } from "@/lib/validation";

export const runtime = "nodejs";

const reverseSchema = z.object({
  reason: z.string().trim().min(8, "Provide a reason of at least 8 characters").max(500),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await guardApi("ledger.adjust", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, reverseSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const [source] = await db
      .select({ id: ledgerTransactions.id })
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.id, id))
      .limit(1);
    if (!source) throw new SecurityError("not_found", "Ledger transaction not found.");

    const approval = await requestApproval(db, {
      kind: "ledger.adjust",
      targetType: "ledger_transaction",
      targetId: id,
      makerId: staff.id,
      makerRole: staff.role,
      permission: "ledger.adjust",
      payload: {
        mode: "reverse",
        transactionId: id,
        reason: parsed.data.reason,
      },
    });

    if (approval.requiresApproval) {
      await recordAudit(db, {
        actorType: "staff",
        actorId: staff.id,
        actorEmail: staff.email,
        actorRole: staff.role,
        action: "admin.ledger_reversal_requested",
        targetType: "ledger_transaction",
        targetId: id,
        ip,
        after: { reason: parsed.data.reason, approvalId: approval.id },
      });
      return NextResponse.json({ ok: true, pending: true, approvalId: approval.id });
    }

    const result = await reverseTransaction(db, {
      transactionId: id,
      reason: parsed.data.reason,
      actorId: staff.id,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.ledger_reversed",
      targetType: "ledger_transaction",
      targetId: id,
      ip,
      after: {
        reason: parsed.data.reason,
        reversalTransactionId: result.id,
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
