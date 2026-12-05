import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { demoTrades } from "@/db/schema";
import type { Db } from "@/db/client";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { SecurityError } from "@/lib/hardening";
import {
  accountBalanceCents,
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
} from "@/lib/ledger";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";
import { parseJson } from "@/lib/validation";
import { clearAccountSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, clearAccountSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const beforeRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(demoTrades)
      .where(eq(demoTrades.userId, id));
    const tradeCount = Number(beforeRows[0]?.count ?? 0);

    const clearedLedgerCents = await db.transaction(async (tx) => {
      const exec = tx as unknown as Db;
      const cash = await ensureUserAccount(exec, id, "cash");
      const clearing = await ensurePlatformAccount(exec, "clearing");
      const balance = await accountBalanceCents(exec, cash);

      if (balance !== 0) {
        const amountCents = Math.abs(balance);
        await postTransaction(exec, {
          type: "admin_account_clear",
          idempotencyKey: `admin:clear:${crypto.randomUUID()}`,
          reference: id,
          memo: "Admin account clear — compensating balance entry",
          createdBy: staff.id,
          entries:
            balance > 0
              ? [
                  { accountId: cash, direction: "debit", amountCents },
                  { accountId: clearing, direction: "credit", amountCents },
                ]
              : [
                  { accountId: clearing, direction: "debit", amountCents },
                  { accountId: cash, direction: "credit", amountCents },
                ],
        });
      }

      await exec.delete(demoTrades).where(eq(demoTrades.userId, id));

      return Math.abs(balance);
    });

    await notify(db, {
      userId: id,
      type: "security",
      title: "Trading account cleared",
      body: "An administrator zeroed this trading account and cleared its trade history. Deposit, ledger and audit records are retained.",
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.account_cleared",
      targetType: "user",
      targetId: id,
      ip,
      before: { tradeCount, clearedLedgerCents },
      after: {
        tradeCount: 0,
        ledgerCashCents: 0,
        depositAuditHistoryRetained: true,
      },
    });

    return NextResponse.json({ ok: true, clearedLedgerCents, clearedTrades: tradeCount });
  } catch (error) {
    return apiError(error);
  }
}
