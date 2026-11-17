import crypto from "node:crypto";
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  depositRequests,
  users,
  userProfiles,
  type DepositRequestRow,
} from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import {
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
} from "@/lib/ledger";

/** Selectable deposit rails. Legacy DB values are kept only for old records. */
export const DEPOSIT_METHODS = [
  "usdt_trc20",
  "usdt_erc20",
  "bitcoin",
  "ethereum",
] as const;

export type DepositMethod = (typeof DEPOSIT_METHODS)[number];

export const DEPOSIT_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const DEPOSIT_METHOD_LABELS: Record<DepositMethod, string> = {
  usdt_trc20: "USDT (TRC20)",
  usdt_erc20: "USDT (ERC20)",
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
};

export type DepositRecord = {
  id: string;
  userId: string;
  reference: string;
  method: DepositMethod;
  amountCents: number;
  currency: string;
  status: DepositStatus;
  clientNote: string | null;
  proofKey: string | null;
  proofFileName: string | null;
  proofMimeType: string | null;
  proofSizeBytes: number | null;
  proofUploadedAt: string | null;
  decisionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  ledgerTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DepositQueueRow = DepositRecord & {
  userEmail: string;
  displayName: string;
};

export type DepositQueueFilter = {
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
};

export type DepositStats = {
  pending: number;
  approvedAmountCents: number;
  total: number;
};

export class DepositError extends Error {
  code:
    | "not_found"
    | "invalid_state"
    | "invalid_amount"
    | "invalid_reason"
    | "proof_required";

  constructor(code: DepositError["code"], message: string) {
    super(message);
    this.name = "DepositError";
    this.code = code;
  }
}

const iso = (value: Date | null) => (value ? new Date(value).toISOString() : null);

function mapDeposit(row: DepositRequestRow): DepositRecord {
  return {
    id: row.id,
    userId: row.userId,
    reference: row.reference,
    method: row.method as DepositMethod,
    amountCents: Number(row.amountCents),
    currency: row.currency,
    status: row.status as DepositStatus,
    clientNote: row.clientNote,
    proofKey: row.proofKey,
    proofFileName: row.proofFileName,
    proofMimeType: row.proofMimeType,
    proofSizeBytes: row.proofSizeBytes == null ? null : Number(row.proofSizeBytes),
    proofUploadedAt: iso(row.proofUploadedAt),
    decisionReason: row.decisionReason,
    reviewedBy: row.reviewedBy,
    reviewedAt: iso(row.reviewedAt),
    ledgerTransactionId: row.ledgerTransactionId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function formatDepositReference() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `DEP-${stamp}-${rand}`;
}

export async function createDepositRequest(
  exec: Executor,
  input: {
    userId: string;
    method: DepositMethod;
    amountCents: number;
    clientNote?: string | null;
  },
): Promise<DepositRecord> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 10_00) {
    throw new DepositError("invalid_amount", "Minimum deposit is $10.00.");
  }
  if (input.amountCents > 250_000_00) {
    throw new DepositError("invalid_amount", "Maximum single deposit is $250,000.00.");
  }

  const id = crypto.randomUUID();
  const reference = formatDepositReference();
  const rows = await exec
    .insert(depositRequests)
    .values({
      id,
      userId: input.userId,
      reference,
      method: input.method,
      amountCents: input.amountCents,
      currency: "USD",
      status: "pending",
      clientNote: input.clientNote?.trim() || null,
    })
    .returning();

  return mapDeposit(rows[0]!);
}

export async function attachDepositProof(
  exec: Executor,
  input: {
    requestId: string;
    userId: string;
    proofKey: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  },
): Promise<DepositRecord> {
  const rows = await exec
    .update(depositRequests)
    .set({
      proofKey: input.proofKey,
      proofFileName: input.fileName,
      proofMimeType: input.mimeType,
      proofSizeBytes: input.sizeBytes,
      proofUploadedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(depositRequests.id, input.requestId),
        eq(depositRequests.userId, input.userId),
        inArray(depositRequests.status, ["pending"]),
      ),
    )
    .returning();

  const row = rows[0];
  if (!row) {
    throw new DepositError("not_found", "Deposit request not found or no longer editable.");
  }
  return mapDeposit(row);
}

export async function getDepositRequest(
  exec: Executor,
  requestId: string,
): Promise<DepositRecord | null> {
  const rows = await exec
    .select()
    .from(depositRequests)
    .where(eq(depositRequests.id, requestId))
    .limit(1);
  return rows[0] ? mapDeposit(rows[0]) : null;
}

export async function listUserDeposits(
  exec: Executor,
  userId: string,
  limit = 25,
): Promise<DepositRecord[]> {
  const rows = await exec
    .select()
    .from(depositRequests)
    .where(eq(depositRequests.userId, userId))
    .orderBy(desc(depositRequests.createdAt))
    .limit(limit);
  return rows.map(mapDeposit);
}

function queueWhere(filter: DepositQueueFilter): SQL | undefined {
  const clauses: SQL[] = [];
  if (filter.status && filter.status !== "all") {
    clauses.push(eq(depositRequests.status, filter.status));
  }
  if (filter.search?.trim()) {
    const needle = `%${filter.search.trim()}%`;
    const search = or(
      ilike(depositRequests.reference, needle),
      ilike(users.email, needle),
      ilike(userProfiles.displayName, needle),
    );
    if (search) clauses.push(search);
  }
  if (clauses.length === 0) return undefined;
  return and(...clauses);
}

export async function listDepositQueue(
  exec: Executor,
  filter: DepositQueueFilter = {},
): Promise<{ requests: DepositQueueRow[]; total: number }> {
  const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);
  const offset = Math.max(filter.offset ?? 0, 0);
  const where = queueWhere(filter);

  const rows = await exec
    .select({
      request: depositRequests,
      userEmail: users.email,
      displayName: userProfiles.displayName,
    })
    .from(depositRequests)
    .innerJoin(users, eq(users.id, depositRequests.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where)
    .orderBy(desc(depositRequests.createdAt))
    .limit(limit)
    .offset(offset);

  const countRows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(depositRequests)
    .innerJoin(users, eq(users.id, depositRequests.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where);

  return {
    requests: rows.map((row) => ({
      ...mapDeposit(row.request),
      userEmail: row.userEmail,
      displayName: row.displayName ?? row.userEmail,
    })),
    total: Number(countRows[0]?.count ?? 0),
  };
}

export async function depositStats(exec: Executor): Promise<DepositStats> {
  const rows = await exec
    .select({
      pending: sql<number>`count(*) filter (where ${depositRequests.status} = 'pending')::int`,
      approvedAmount: sql<string | number>`coalesce(sum(${depositRequests.amountCents}) filter (where ${depositRequests.status} = 'approved'), 0)`,
      total: sql<number>`count(*)::int`,
    })
    .from(depositRequests);

  const row = rows[0];
  return {
    pending: Number(row?.pending ?? 0),
    approvedAmountCents: Number(row?.approvedAmount ?? 0),
    total: Number(row?.total ?? 0),
  };
}

export type ReviewDepositInput = {
  requestId: string;
  reviewerId: string;
  decision: "approved" | "rejected";
  reason?: string | null;
};

/**
 * Approves or rejects a deposit. Approval is the only action that moves money:
 * it credits the client's cash account and debits platform clearing in one
 * balanced, idempotent ledger transaction.
 */
export async function reviewDepositRequest(
  db: Db,
  input: ReviewDepositInput,
): Promise<DepositRecord> {
  if (input.decision === "rejected" && !input.reason?.trim()) {
    throw new DepositError("invalid_reason", "Provide a reason for the rejection.");
  }

  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(depositRequests)
      .where(eq(depositRequests.id, input.requestId))
      .limit(1)
      .for("update");

    const request = rows[0];
    if (!request) throw new DepositError("not_found", "Deposit request not found.");
    if (request.status !== "pending") {
      throw new DepositError("invalid_state", "This deposit has already been reviewed.");
    }

    if (input.decision === "rejected") {
      await tx
        .update(depositRequests)
        .set({
          status: "rejected",
          decisionReason: input.reason?.trim() || null,
          reviewedBy: input.reviewerId,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(depositRequests.id, request.id));
      return;
    }

    const cash = await ensureUserAccount(tx as unknown as Executor, request.userId, "cash");
    const clearing = await ensurePlatformAccount(tx as unknown as Executor, "clearing");
    const amount = Number(request.amountCents);

    const posting = await postTransaction(tx as unknown as Executor, {
      type: "deposit",
      idempotencyKey: `deposit:approve:${request.id}`,
      reference: request.reference,
      memo: `Deposit approved — ${DEPOSIT_METHOD_LABELS[request.method as DepositMethod] ?? request.method}`,
      createdBy: input.reviewerId,
      entries: [
        { accountId: clearing, direction: "debit", amountCents: amount },
        { accountId: cash, direction: "credit", amountCents: amount },
      ],
    });

    await tx
      .update(depositRequests)
      .set({
        status: "approved",
        decisionReason: input.reason?.trim() || null,
        reviewedBy: input.reviewerId,
        reviewedAt: new Date(),
        ledgerTransactionId: posting.id,
        updatedAt: new Date(),
      })
      .where(eq(depositRequests.id, request.id));
  });

  const updated = await getDepositRequest(db, input.requestId);
  if (!updated) throw new DepositError("not_found", "Deposit request not found.");
  return updated;
}

export async function cancelDepositRequest(
  exec: Executor,
  requestId: string,
  userId: string,
): Promise<DepositRecord> {
  const rows = await exec
    .update(depositRequests)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(
      and(
        eq(depositRequests.id, requestId),
        eq(depositRequests.userId, userId),
        eq(depositRequests.status, "pending"),
      ),
    )
    .returning();

  const row = rows[0];
  if (!row) throw new DepositError("not_found", "Deposit request not found or cannot be cancelled.");
  return mapDeposit(row);
}
