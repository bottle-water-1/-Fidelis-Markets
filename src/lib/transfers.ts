import crypto from "node:crypto";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { transfers, users, userProfiles, type TransferRow } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import {
  LedgerError,
  assertSufficientFunds,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";

export type TransferRecord = {
  id: string;
  fromUserId: string;
  toUserId: string;
  reference: string;
  amountCents: number;
  feeCents: number;
  note: string | null;
  status: string;
  ledgerTransactionId: string | null;
  createdAt: string;
};

export type TransferWithParties = TransferRecord & {
  fromEmail: string;
  fromName: string;
  toEmail: string;
  toName: string;
};

export class TransferError extends Error {
  code:
    | "not_found"
    | "invalid_amount"
    | "insufficient_funds"
    | "self_transfer"
    | "recipient_not_found";

  constructor(code: TransferError["code"], message: string) {
    super(message);
    this.name = "TransferError";
    this.code = code;
  }
}

function mapTransfer(row: TransferRow): TransferRecord {
  return {
    id: row.id,
    fromUserId: row.fromUserId,
    toUserId: row.toUserId,
    reference: row.reference,
    amountCents: Number(row.amountCents),
    feeCents: Number(row.feeCents),
    note: row.note,
    status: row.status,
    ledgerTransactionId: row.ledgerTransactionId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function formatTransferReference() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `TRF-${stamp}-${rand}`;
}

export async function resolveTransferRecipient(
  exec: Executor,
  raw: string,
): Promise<{ id: string; email: string; displayName: string } | null> {
  const needle = raw.trim().toLowerCase();
  if (!needle) return null;

  const rows = await exec
    .select({
      id: users.id,
      email: users.email,
      displayName: userProfiles.displayName,
    })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(or(eq(users.email, needle), eq(userProfiles.username, needle)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName ?? row.email,
  };
}

export async function createInternalTransfer(
  db: Db,
  input: { fromUserId: string; recipient: string; amountCents: number; note?: string | null },
): Promise<TransferRecord> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 50_00) {
    throw new TransferError("invalid_amount", "Minimum transfer is $50.00.");
  }
  if (input.amountCents > 100_000_00) {
    throw new TransferError("invalid_amount", "Maximum single transfer is $100,000.00.");
  }

  const transferId = await db.transaction(async (tx) => {
    const recipient = await resolveTransferRecipient(tx as unknown as Executor, input.recipient);
    if (!recipient) throw new TransferError("recipient_not_found", "No account matches that email or username.");
    if (recipient.id === input.fromUserId) {
      throw new TransferError("self_transfer", "You cannot transfer funds to your own account.");
    }

    const cashBalance = await userCashBalanceCents(tx as unknown as Executor, input.fromUserId);
    try {
      assertSufficientFunds(cashBalance, input.amountCents);
    } catch (error) {
      if (error instanceof LedgerError && error.code === "insufficient_funds") {
        throw new TransferError("insufficient_funds", "Insufficient available balance.");
      }
      throw error;
    }

    const fromCash = await ensureUserAccount(tx as unknown as Executor, input.fromUserId, "cash");
    const toCash = await ensureUserAccount(tx as unknown as Executor, recipient.id, "cash");
    const id = crypto.randomUUID();
    const reference = formatTransferReference();

    const posting = await postTransaction(tx as unknown as Executor, {
      type: "transfer",
      idempotencyKey: `transfer:${id}`,
      reference,
      memo: input.note?.trim() || `Internal transfer to ${recipient.displayName}`,
      createdBy: input.fromUserId,
      entries: [
        { accountId: fromCash, direction: "debit", amountCents: input.amountCents },
        { accountId: toCash, direction: "credit", amountCents: input.amountCents },
      ],
    });

    await tx.insert(transfers).values({
      id,
      fromUserId: input.fromUserId,
      toUserId: recipient.id,
      reference,
      amountCents: input.amountCents,
      feeCents: 0,
      note: input.note?.trim() || null,
      status: "completed",
      ledgerTransactionId: posting.id,
    });

    return id;
  });

  const record = await getTransfer(db, transferId);
  if (!record) throw new TransferError("not_found", "Transfer was not recorded.");
  return record;
}

export async function getTransfer(exec: Executor, id: string): Promise<TransferRecord | null> {
  const rows = await exec.select().from(transfers).where(eq(transfers.id, id)).limit(1);
  return rows[0] ? mapTransfer(rows[0]) : null;
}

export async function listUserTransfers(
  exec: Executor,
  userId: string,
  limit = 25,
): Promise<TransferRecord[]> {
  const rows = await exec
    .select()
    .from(transfers)
    .where(or(eq(transfers.fromUserId, userId), eq(transfers.toUserId, userId)))
    .orderBy(desc(transfers.createdAt))
    .limit(limit);
  return rows.map(mapTransfer);
}

export async function transferStats(exec: Executor) {
  const rows = await exec
    .select({
      count: sql<number>`count(*)::int`,
      volume: sql<string | number>`coalesce(sum(${transfers.amountCents}), 0)`,
    })
    .from(transfers);
  return {
    count: Number(rows[0]?.count ?? 0),
    volumeCents: Number(rows[0]?.volume ?? 0),
  };
}
