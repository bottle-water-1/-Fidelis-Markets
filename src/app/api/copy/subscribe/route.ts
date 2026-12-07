import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { copySubscriptions } from "@/db/schema";
import { getDb, type Db, type Executor } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { KycGateError, requireKycFor } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import {
  LedgerError,
  assertSufficientFunds,
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";
import { copySubscribeSchema, moneyToCents, parseJson } from "@/lib/validation";
import { subscribeToLeader } from "@/lib/copy-trading";

export const runtime = "nodejs";

const copySubscribeExtendedSchema = copySubscribeSchema.extend({
  maxAllocation: z.coerce.number().finite().min(0).optional(),
  stopLossPct: z.coerce.number().int().min(1).max(100).optional(),
});

class CopySubscriptionError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "CopySubscriptionError";
    this.status = status;
    this.code = code;
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`copy:subscribe:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, copySubscribeExtendedSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const amountCents = moneyToCents(parsed.data.amount);
  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    await requireKycFor(db, user.id, "copy");

    const active = await db
      .select({ id: copySubscriptions.id })
      .from(copySubscriptions)
      .where(
        and(
          eq(copySubscriptions.userId, user.id),
          eq(copySubscriptions.leaderId, parsed.data.leaderId),
          eq(copySubscriptions.status, "active"),
        ),
      )
      .limit(1);
    if (active[0]) {
      throw new CopySubscriptionError(409, "You already have an active subscription to this leader.");
    }

    const subscriptionId = await db.transaction(async (tx) => {
      const balance = await userCashBalanceCents(tx as unknown as Executor, user.id);
      try {
        assertSufficientFunds(balance, amountCents);
      } catch (error) {
        if (error instanceof LedgerError && error.code === "insufficient_funds") {
          throw new CopySubscriptionError(
            409,
            "Insufficient available balance.",
            "insufficient_funds",
          );
        }
        throw error;
      }

      const cash = await ensureUserAccount(tx as unknown as Executor, user.id, "cash");
      const locked = await ensurePlatformAccount(tx as unknown as Executor, "locked");

      // subscribeToLeader does not accept risk controls, so they are persisted
      // on the subscription record immediately after it is created.
      const id = await subscribeToLeader(tx as unknown as Db, {
        userId: user.id,
        leaderId: parsed.data.leaderId,
        allocationCents: amountCents,
      });

      await postTransaction(tx as unknown as Executor, {
        type: "copy_subscription",
        idempotencyKey: `copy:${id}`,
        reference: `COPY-${id.slice(0, 8).toUpperCase()}`,
        memo: "Copy trading allocation locked",
        createdBy: user.id,
        entries: [
          { accountId: cash, direction: "debit", amountCents },
          { accountId: locked, direction: "credit", amountCents },
        ],
      });

      if (parsed.data.maxAllocation !== undefined || parsed.data.stopLossPct !== undefined) {
        await tx
          .update(copySubscriptions)
          .set({
            ...(parsed.data.maxAllocation !== undefined
              ? { maxAllocationCents: moneyToCents(parsed.data.maxAllocation) }
              : {}),
            ...(parsed.data.stopLossPct !== undefined
              ? { stopLossPct: parsed.data.stopLossPct }
              : {}),
          })
          .where(eq(copySubscriptions.id, id));
      }

      return id;
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "copy.subscribed",
      targetType: "copy_subscription",
      targetId: subscriptionId,
      ip,
      after: {
        leaderId: parsed.data.leaderId,
        amountCents,
        maxAllocationCents:
          parsed.data.maxAllocation === undefined
            ? null
            : moneyToCents(parsed.data.maxAllocation),
        stopLossPct: parsed.data.stopLossPct ?? null,
      },
    });

    await notify(db, {
      userId: user.id,
      type: "trade",
      title: "Copy subscription active",
      body: `Your $${(amountCents / 100).toFixed(2)} allocation is now following the selected leader.`,
    });

    return NextResponse.json({ ok: true, subscriptionId }, { status: 201 });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof KycGateError) {
      return NextResponse.json({ error: error.message, code: "kyc_required" }, { status: 403 });
    }
    if (error instanceof CopySubscriptionError) {
      return NextResponse.json(
        { error: error.message, ...(error.code ? { code: error.code } : {}) },
        { status: error.status },
      );
    }
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("copy subscribe failed", error);
    return NextResponse.json({ error: "Could not subscribe to this leader." }, { status: 500 });
  }
}
