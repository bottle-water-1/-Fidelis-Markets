import crypto from "node:crypto";
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  withdrawalRequests,
  users,
  userProfiles,
  type WithdrawalRequestRow,
} from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import {
  LedgerError,
  assertSufficientFunds,
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";

/** Selectable payout rails. Legacy DB values are kept only for old records. */
export {
  WITHDRAWAL_METHODS,
  WITHDRAWAL_METHOD_LABELS,
  withdrawalDestinationHint,
  withdrawalMethodLabel,
} from "@/lib/withdrawal-methods";
export type { WithdrawalMethod } from "@/lib/withdrawal-methods";

import { withdrawalMethodLabel, type WithdrawalMethod } from "@/lib/withdrawal-methods";

export const WITHDRAWAL_STATUSES = [
  "awaiting_code",
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;
export type WithdrawalStatus = (typeof WITHDRAWAL_STATUSES)[number];

export type WithdrawalRecord = {
  id: string;
  userId: string;
  reference: string;
  method: WithdrawalMethod;
  amountCents: number;
  feeCents: number;
  netCents: number;
  currency: string;
  status: WithdrawalStatus;
  destination: string;
  codeIssuedAt: string | null;
  codeExpiresAt: string | null;
  codeVerifiedAt: string | null;
  decisionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  holdTransactionId: string | null;
  settleTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WithdrawalQueueRow = WithdrawalRecord & {
  userEmail: string;
  displayName: string;
};

export type WithdrawalQueueFilter = {
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
};

export type WithdrawalStats = {
  pending: number;
  awaitingCode: number;
  approvedAmountCents: number;
  total: number;
};

export class WithdrawalError extends Error {
  code:
    | "not_found"
    | "invalid_state"
    | "invalid_amount"
    | "insufficient_funds"
    | "invalid_reason"
    | "invalid_code"
    | "code_expired"
    | "too_many_attempts";

  constructor(code: WithdrawalError["code"], message: string) {
    super(message);
    this.name = "WithdrawalError";
    this.code = code;
  }
}

const iso = (value: Date | null) => (value ? new Date(value).toISOString() : null);

function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function generateCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

function mapWithdrawal(row: WithdrawalRequestRow): WithdrawalRecord {
  return {
    id: row.id,
    userId: row.userId,
    reference: row.reference,
    method: row.method as WithdrawalMethod,
    amountCents: Number(row.amountCents),
    feeCents: Number(row.feeCents),
    netCents: Number(row.netCents),
    currency: row.currency,
    status: row.status as WithdrawalStatus,
    destination: row.destination,
    codeIssuedAt: iso(row.codeIssuedAt),
    codeExpiresAt: iso(row.codeExpiresAt),
    codeVerifiedAt: iso(row.codeVerifiedAt),
    decisionReason: row.decisionReason,
    reviewedBy: row.reviewedBy,
    reviewedAt: iso(row.reviewedAt),
    holdTransactionId: row.holdTransactionId,
    settleTransactionId: row.settleTransactionId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function formatWithdrawalReference() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `WDR-${stamp}-${rand}`;
}

export type CreateWithdrawalInput = {
  userId: string;
  method: WithdrawalMethod;
  amountCents: number;
  destination: string;
};

export type CreateWithdrawalResult = {
  request: WithdrawalRecord;
  /** Demo-only: shown once so the client/support flow can be exercised without email/SMS. */
  verificationCode: string;
};

/**
 * Creates a withdrawal request and immediately places a hold on the client's
 * cash (cash → locked). The hold prevents double-spending while the request is
 * awaiting code verification and staff review.
 */
export async function createWithdrawalRequest(
  db: Db,
  input: CreateWithdrawalInput,
): Promise<CreateWithdrawalResult> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 50_00) {
    throw new WithdrawalError("invalid_amount", "Minimum withdrawal is $50.00.");
  }
  if (input.amountCents > 250_000_00) {
    throw new WithdrawalError("invalid_amount", "Maximum single withdrawal is $250,000.00.");
  }

  const destination = input.destination.trim();
  if (destination.length < 6) {
    throw new WithdrawalError("invalid_amount", "Enter a valid payout destination.");
  }

  const feeCents = 0;
  const netCents = input.amountCents - feeCents;
  const code = generateCode();
  const codeHash = hashCode(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);

  const requestId = await db.transaction(async (tx) => {
    const cashBalance = await userCashBalanceCents(tx as unknown as Executor, input.userId);
    try {
      assertSufficientFunds(cashBalance, input.amountCents);
    } catch (error) {
      if (error instanceof LedgerError && error.code === "insufficient_funds") {
        throw new WithdrawalError("insufficient_funds", "Insufficient available balance.");
      }
      throw error;
    }

    const cash = await ensureUserAccount(tx as unknown as Executor, input.userId, "cash");
    const locked = await ensureUserAccount(tx as unknown as Executor, input.userId, "locked");
    const id = crypto.randomUUID();
    const reference = formatWithdrawalReference();

    const hold = await postTransaction(tx as unknown as Executor, {
      type: "withdrawal_hold",
      idempotencyKey: `withdrawal:hold:${id}`,
      reference,
      memo: "Withdrawal funds placed on hold",
      createdBy: input.userId,
      entries: [
        { accountId: cash, direction: "debit", amountCents: input.amountCents },
        { accountId: locked, direction: "credit", amountCents: input.amountCents },
      ],
    });

    await tx.insert(withdrawalRequests).values({
      id,
      userId: input.userId,
      reference,
      method: input.method,
      amountCents: input.amountCents,
      feeCents,
      netCents,
      currency: "USD",
      status: "awaiting_code",
      destination,
      verificationCodeHash: codeHash,
      codeIssuedAt: now,
      codeExpiresAt: expiresAt,
      codeAttempts: 0,
      holdTransactionId: hold.id,
    });

    return id;
  });

  const request = await getWithdrawalRequest(db, requestId);
  if (!request) throw new WithdrawalError("not_found", "Withdrawal request was not created.");
  return { request, verificationCode: code };
}

export async function getWithdrawalRequest(
  exec: Executor,
  requestId: string,
): Promise<WithdrawalRecord | null> {
  const rows = await exec
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.id, requestId))
    .limit(1);
  return rows[0] ? mapWithdrawal(rows[0]) : null;
}

export async function listUserWithdrawals(
  exec: Executor,
  userId: string,
  limit = 25,
): Promise<WithdrawalRecord[]> {
  const rows = await exec
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.userId, userId))
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(limit);
  return rows.map(mapWithdrawal);
}

function queueWhere(filter: WithdrawalQueueFilter): SQL | undefined {
  const clauses: SQL[] = [];
  if (filter.status && filter.status !== "all") {
    if (filter.status === "open") {
      clauses.push(inArray(withdrawalRequests.status, ["awaiting_code", "pending"]));
    } else {
      clauses.push(eq(withdrawalRequests.status, filter.status));
    }
  }
  if (filter.search?.trim()) {
    const needle = `%${filter.search.trim()}%`;
    const search = or(
      ilike(withdrawalRequests.reference, needle),
      ilike(users.email, needle),
      ilike(userProfiles.displayName, needle),
    );
    if (search) clauses.push(search);
  }
  if (clauses.length === 0) return undefined;
  return and(...clauses);
}

export async function listWithdrawalQueue(
  exec: Executor,
  filter: WithdrawalQueueFilter = {},
): Promise<{ requests: WithdrawalQueueRow[]; total: number }> {
  const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);
  const offset = Math.max(filter.offset ?? 0, 0);
  const where = queueWhere(filter);

  const rows = await exec
    .select({
      request: withdrawalRequests,
      userEmail: users.email,
      displayName: userProfiles.displayName,
    })
    .from(withdrawalRequests)
    .innerJoin(users, eq(users.id, withdrawalRequests.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where)
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(limit)
    .offset(offset);

  const countRows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(withdrawalRequests)
    .innerJoin(users, eq(users.id, withdrawalRequests.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where);

  return {
    requests: rows.map((row) => ({
      ...mapWithdrawal(row.request),
      userEmail: row.userEmail,
      displayName: row.displayName ?? row.userEmail,
    })),
    total: Number(countRows[0]?.count ?? 0),
  };
}

export async function withdrawalStats(exec: Executor): Promise<WithdrawalStats> {
  const rows = await exec
    .select({
      pending: sql<number>`count(*) filter (where ${withdrawalRequests.status} = 'pending')::int`,
      awaitingCode: sql<number>`count(*) filter (where ${withdrawalRequests.status} = 'awaiting_code')::int`,
      approvedAmount: sql<string | number>`coalesce(sum(${withdrawalRequests.amountCents}) filter (where ${withdrawalRequests.status} = 'approved'), 0)`,
      total: sql<number>`count(*)::int`,
    })
    .from(withdrawalRequests);

  const row = rows[0];
  return {
    pending: Number(row?.pending ?? 0),
    awaitingCode: Number(row?.awaitingCode ?? 0),
    approvedAmountCents: Number(row?.approvedAmount ?? 0),
    total: Number(row?.total ?? 0),
  };
}

export async function verifyWithdrawalCode(
  exec: Executor,
  input: { requestId: string; userId: string; code: string },
): Promise<WithdrawalRecord> {
  const rows = await exec
    .select()
    .from(withdrawalRequests)
    .where(
      and(eq(withdrawalRequests.id, input.requestId), eq(withdrawalRequests.userId, input.userId)),
    )
    .limit(1);

  const request = rows[0];
  if (!request) throw new WithdrawalError("not_found", "Withdrawal request not found.");
  if (request.status !== "awaiting_code") {
    throw new WithdrawalError("invalid_state", "This withdrawal is not awaiting a code.");
  }
  if (!request.verificationCodeHash || !request.codeExpiresAt) {
    throw new WithdrawalError("invalid_code", "No verification code is active for this request.");
  }
  if (request.codeExpiresAt.getTime() < Date.now()) {
    throw new WithdrawalError("code_expired", "The verification code has expired. Contact support for a new code.");
  }
  if (request.codeAttempts >= 8) {
    throw new WithdrawalError("too_many_attempts", "Too many incorrect attempts. Contact support.");
  }

  const matches = hashCode(input.code.trim()) === request.verificationCodeHash;
  if (!matches) {
    await exec
      .update(withdrawalRequests)
      .set({ codeAttempts: request.codeAttempts + 1, updatedAt: new Date() })
      .where(eq(withdrawalRequests.id, request.id));
    throw new WithdrawalError("invalid_code", "The verification code is incorrect.");
  }

  const updated = await exec
    .update(withdrawalRequests)
    .set({
      status: "pending",
      codeVerifiedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(withdrawalRequests.id, request.id))
    .returning();

  return mapWithdrawal(updated[0]!);
}

/** Staff/support issues a fresh code (demo flow stands in for email/SMS). */
export async function issueWithdrawalCode(
  exec: Executor,
  requestId: string,
): Promise<{ request: WithdrawalRecord; code: string }> {
  const existing = await getWithdrawalRequest(exec, requestId);
  if (!existing) throw new WithdrawalError("not_found", "Withdrawal request not found.");
  if (existing.status !== "awaiting_code") {
    throw new WithdrawalError("invalid_state", "This withdrawal is not awaiting a code.");
  }

  const code = generateCode();
  const now = new Date();
  const rows = await exec
    .update(withdrawalRequests)
    .set({
      verificationCodeHash: hashCode(code),
      codeIssuedAt: now,
      codeExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
      codeAttempts: 0,
      updatedAt: now,
    })
    .where(eq(withdrawalRequests.id, requestId))
    .returning();

  return { request: mapWithdrawal(rows[0]!), code };
}

export type ReviewWithdrawalInput = {
  requestId: string;
  reviewerId: string;
  decision: "approved" | "rejected";
  reason?: string | null;
};

async function refundHold(
  tx: Executor,
  request: WithdrawalRequestRow,
  reviewerId: string,
  reason: string,
) {
  const amount = Number(request.amountCents);
  const cash = await ensureUserAccount(tx, request.userId, "cash");
  const locked = await ensureUserAccount(tx, request.userId, "locked");

  await postTransaction(tx, {
    type: "withdrawal_refund",
    idempotencyKey: `withdrawal:refund:${request.id}`,
    reference: request.reference,
    memo: reason,
    createdBy: reviewerId,
    entries: [
      { accountId: locked, direction: "debit", amountCents: amount },
      { accountId: cash, direction: "credit", amountCents: amount },
    ],
  });
}

export async function reviewWithdrawalRequest(
  db: Db,
  input: ReviewWithdrawalInput,
): Promise<WithdrawalRecord> {
  if (input.decision === "rejected" && !input.reason?.trim()) {
    throw new WithdrawalError("invalid_reason", "Provide a reason for the rejection.");
  }

  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, input.requestId))
      .limit(1)
      .for("update");

    const request = rows[0];
    if (!request) throw new WithdrawalError("not_found", "Withdrawal request not found.");
    if (request.status !== "pending") {
      throw new WithdrawalError("invalid_state", "Only verified (pending review) withdrawals can be decided.");
    }

    if (input.decision === "rejected") {
      await refundHold(
        tx as unknown as Executor,
        request,
        input.reviewerId,
        `Withdrawal rejected — ${input.reason?.trim()}`,
      );
      await tx
        .update(withdrawalRequests)
        .set({
          status: "rejected",
          decisionReason: input.reason?.trim() || null,
          reviewedBy: input.reviewerId,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(withdrawalRequests.id, request.id));
      return;
    }

    const amount = Number(request.amountCents);
    const locked = await ensureUserAccount(tx as unknown as Executor, request.userId, "locked");
    const payouts = await ensurePlatformAccount(tx as unknown as Executor, "payouts");

    const settle = await postTransaction(tx as unknown as Executor, {
      type: "withdrawal",
      idempotencyKey: `withdrawal:settle:${request.id}`,
      reference: request.reference,
      memo: `Withdrawal approved - ${withdrawalMethodLabel(request.method)}`,
      createdBy: input.reviewerId,
      entries: [
        { accountId: locked, direction: "debit", amountCents: amount },
        { accountId: payouts, direction: "credit", amountCents: amount },
      ],
    });

    await tx
      .update(withdrawalRequests)
      .set({
        status: "approved",
        decisionReason: input.reason?.trim() || null,
        reviewedBy: input.reviewerId,
        reviewedAt: new Date(),
        settleTransactionId: settle.id,
        updatedAt: new Date(),
      })
      .where(eq(withdrawalRequests.id, request.id));
  });

  const updated = await getWithdrawalRequest(db, input.requestId);
  if (!updated) throw new WithdrawalError("not_found", "Withdrawal request not found.");
  return updated;
}

/**
 * Client cancellation before settlement. Allowed while the request is awaiting
 * a code or already pending staff review; held funds are returned immediately
 * and the request stays visible as cancelled in the admin queue.
 */
export async function cancelWithdrawalRequest(
  db: Db,
  requestId: string,
  userId: string,
): Promise<WithdrawalRecord> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(withdrawalRequests)
      .where(and(eq(withdrawalRequests.id, requestId), eq(withdrawalRequests.userId, userId)))
      .limit(1)
      .for("update");

    const request = rows[0];
    if (!request) throw new WithdrawalError("not_found", "Withdrawal request not found.");
    if (request.status !== "awaiting_code" && request.status !== "pending") {
      throw new WithdrawalError(
        "invalid_state",
        "This withdrawal can no longer be cancelled. Contact support for help.",
      );
    }

    await refundHold(tx as unknown as Executor, request, userId, "Withdrawal cancelled by client");
    await tx
      .update(withdrawalRequests)
      .set({
        status: "cancelled",
        decisionReason: "Cancelled by client before settlement",
        updatedAt: new Date(),
      })
      .where(eq(withdrawalRequests.id, request.id));
  });

  const updated = await getWithdrawalRequest(db, requestId);
  if (!updated) throw new WithdrawalError("not_found", "Withdrawal request not found.");
  return updated;
}

export type StaffCancelWithdrawalInput = {
  requestId: string;
  reviewerId: string;
  reason?: string | null;
};

/**
 * Staff cancellation, available before or after code verification. This is the
 * escape hatch for a request that should not proceed: finance can stop it while
 * it is still awaiting a code, without asking the client to verify first.
 */
export async function cancelWithdrawalByStaff(
  db: Db,
  input: StaffCancelWithdrawalInput,
): Promise<WithdrawalRecord> {
  const reason = input.reason?.trim() || "Cancelled by staff";

  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, input.requestId))
      .limit(1)
      .for("update");

    const request = rows[0];
    if (!request) throw new WithdrawalError("not_found", "Withdrawal request not found.");
    if (request.status !== "awaiting_code" && request.status !== "pending") {
      throw new WithdrawalError(
        "invalid_state",
        "Only withdrawals awaiting a code or pending review can be cancelled.",
      );
    }

    await refundHold(
      tx as unknown as Executor,
      request,
      input.reviewerId,
      `Withdrawal cancelled by staff - ${reason}`,
    );
    await tx
      .update(withdrawalRequests)
      .set({
        status: "cancelled",
        decisionReason: reason,
        reviewedBy: input.reviewerId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(withdrawalRequests.id, request.id));
  });

  const updated = await getWithdrawalRequest(db, input.requestId);
  if (!updated) throw new WithdrawalError("not_found", "Withdrawal request not found.");
  return updated;
}
