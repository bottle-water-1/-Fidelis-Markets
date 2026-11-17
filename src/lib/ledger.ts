import crypto from "node:crypto";
import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { accounts, ledgerEntries, ledgerTransactions } from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import { queryRows } from "@/db/client";

export type Direction = "debit" | "credit";
export type OwnerType = "user" | "platform";
export type AccountKind =
  | "cash"
  | "bonus"
  | "locked"
  | "receivable"
  | "clearing"
  | "fees"
  | "payouts"
  | "platform";

export type LedgerEntryInput = {
  accountId: string;
  direction: Direction;
  /** Always a positive integer number of minor units (cents). */
  amountCents: number;
  currency?: string;
};

export type PostTransactionInput = {
  type: string;
  entries: LedgerEntryInput[];
  idempotencyKey?: string | null;
  reference?: string | null;
  memo?: string | null;
  createdBy?: string | null;
  /** Optional backdating used by seed data; defaults to now(). */
  createdAt?: Date;
};

export type PostTransactionResult = {
  id: string;
  duplicate: boolean;
};

export class LedgerError extends Error {
  code:
    | "unbalanced"
    | "invalid_amount"
    | "too_few_entries"
    | "insufficient_funds"
    | "invalid_account";
  constructor(code: LedgerError["code"], message: string) {
    super(message);
    this.name = "LedgerError";
    this.code = code;
  }
}

const UNIQUE_VIOLATION = "23505";

function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    const code = (current as { code?: string }).code;
    if (code) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export function isUniqueViolation(error: unknown): boolean {
  return pgErrorCode(error) === UNIQUE_VIOLATION;
}

export async function ensureAccount(
  exec: Executor,
  input: { ownerType: OwnerType; ownerId: string; kind: AccountKind; currency?: string },
): Promise<string> {
  const currency = input.currency ?? "USD";
  const locate = () =>
    exec
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.ownerType, input.ownerType),
          eq(accounts.ownerId, input.ownerId),
          eq(accounts.kind, input.kind),
          eq(accounts.currency, currency),
        ),
      )
      .limit(1);

  const existing = await locate();
  if (existing[0]) return existing[0].id;

  const inserted = await exec
    .insert(accounts)
    .values({
      id: crypto.randomUUID(),
      ownerType: input.ownerType,
      ownerId: input.ownerId,
      kind: input.kind,
      currency,
    })
    .onConflictDoNothing()
    .returning({ id: accounts.id });

  if (inserted[0]) return inserted[0].id;

  // Lost a race with a concurrent creator — read theirs.
  const again = await locate();
  if (!again[0]) {
    throw new LedgerError("invalid_account", "Unable to resolve ledger account.");
  }
  return again[0].id;
}

export function ensureUserAccount(
  exec: Executor,
  userId: string,
  kind: AccountKind = "cash",
  currency = "USD",
): Promise<string> {
  return ensureAccount(exec, { ownerType: "user", ownerId: userId, kind, currency });
}

export function ensurePlatformAccount(
  exec: Executor,
  kind: AccountKind = "clearing",
  currency = "USD",
): Promise<string> {
  return ensureAccount(exec, { ownerType: "platform", ownerId: "platform", kind, currency });
}

/**
 * Balance convention: credit increases an account, debit decreases it.
 * Every posted transaction keeps total debits === total credits, so the sum of
 * all account balances across the ledger is always zero.
 */
export async function accountBalanceCents(exec: Executor, accountId: string): Promise<number> {
  const rows = await queryRows<{ balance: string | number | null }>(
    exec,
    sql`
      select coalesce(
        sum(case when direction = 'credit' then amount_cents else -amount_cents end),
        0
      ) as balance
      from ledger_entries
      where account_id = ${accountId}
    `,
  );
  return Number(rows[0]?.balance ?? 0);
}

export async function userCashBalanceCents(
  exec: Executor,
  userId: string,
  currency = "USD",
): Promise<number> {
  const accountId = await ensureUserAccount(exec, userId, "cash", currency);
  return accountBalanceCents(exec, accountId);
}

export function assertSufficientFunds(balanceCents: number, amountCents: number) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new LedgerError("invalid_amount", "Amount must be a positive integer.");
  }
  if (balanceCents < amountCents) {
    throw new LedgerError("insufficient_funds", "Insufficient available balance.");
  }
}

function validateEntries(entries: LedgerEntryInput[]) {
  if (!Array.isArray(entries) || entries.length < 2) {
    throw new LedgerError("too_few_entries", "A transaction requires at least two entries.");
  }

  let debitTotal = 0;
  let creditTotal = 0;
  for (const entry of entries) {
    if (!Number.isInteger(entry.amountCents) || entry.amountCents <= 0) {
      throw new LedgerError("invalid_amount", "Entry amounts must be positive integers.");
    }
    if (entry.direction === "debit") debitTotal += entry.amountCents;
    else if (entry.direction === "credit") creditTotal += entry.amountCents;
    else throw new LedgerError("invalid_amount", "Unknown entry direction.");
  }

  if (debitTotal !== creditTotal) {
    throw new LedgerError(
      "unbalanced",
      `Transaction is not balanced (debits ${debitTotal} vs credits ${creditTotal}).`,
    );
  }
}

async function writePosting(
  exec: Executor,
  input: PostTransactionInput,
): Promise<PostTransactionResult> {
  const id = crypto.randomUUID();
  await exec.insert(ledgerTransactions).values({
    id,
    type: input.type,
    idempotencyKey: input.idempotencyKey ?? null,
    reference: input.reference ?? null,
    memo: input.memo ?? null,
    createdBy: input.createdBy ?? null,
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  });

  await exec.insert(ledgerEntries).values(
    input.entries.map((entry) => ({
      id: crypto.randomUUID(),
      transactionId: id,
      accountId: entry.accountId,
      direction: entry.direction,
      amountCents: entry.amountCents,
      currency: entry.currency ?? "USD",
    })),
  );

  return { id, duplicate: false };
}

export async function postTransaction(
  exec: Executor,
  input: PostTransactionInput,
): Promise<PostTransactionResult> {
  validateEntries(input.entries);

  const existingFor = async () => {
    if (!input.idempotencyKey) return null;
    const rows = await exec
      .select({ id: ledgerTransactions.id })
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.idempotencyKey, input.idempotencyKey))
      .limit(1);
    return rows[0] ?? null;
  };

  const existing = await existingFor();
  if (existing) return { id: existing.id, duplicate: true };

  try {
    // Nested when already inside a service transaction (savepoint), otherwise
    // this is a real transaction and the posting is all-or-nothing.
    return await exec.transaction((tx) => writePosting(tx as unknown as Executor, input));
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await existingFor();
      if (raced) return { id: raced.id, duplicate: true };
    }
    throw error;
  }
}

export type UserTransactionRow = {
  id: string;
  type: string;
  reference: string | null;
  memo: string | null;
  createdAt: string;
  amountCents: number;
};

export async function listUserTransactions(
  exec: Executor,
  userId: string,
  limit = 20,
): Promise<UserTransactionRow[]> {
  const accountId = await ensureUserAccount(exec, userId);
  const rows = await queryRows<{
    id: string;
    type: string;
    reference: string | null;
    memo: string | null;
    created_at: Date | string;
    net: string | number;
  }>(exec, sql`
    select t.id,
           t.type,
           t.reference,
           t.memo,
           t.created_at,
           sum(case e.direction when 'credit' then e.amount_cents else -e.amount_cents end) as net
    from ledger_entries e
    join ledger_transactions t on t.id = e.transaction_id
    where e.account_id = ${accountId}
    group by t.id
    order by t.created_at desc
    limit ${limit}
  `);

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    reference: row.reference ?? null,
    memo: row.memo ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    amountCents: Number(row.net),
  }));
}

/**
 * Corrections are never edits: this posts a new, balanced transaction whose
 * entries mirror the original with directions swapped. The original history is
 * immutable and the reversal is idempotent per source transaction.
 */
export async function reverseTransaction(
  db: Db,
  input: { transactionId: string; reason: string; actorId?: string | null },
): Promise<{ id: string; duplicate: boolean }> {
  const rows = await db
    .select()
    .from(ledgerEntries)
    .where(eq(ledgerEntries.transactionId, input.transactionId));
  if (rows.length === 0) throw new LedgerError("invalid_account", "Transaction not found.");

  return postTransaction(db, {
    type: "adjustment_reversal",
    idempotencyKey: `reversal:${input.transactionId}`,
    reference: `REV-${input.transactionId.slice(0, 8).toUpperCase()}`,
    memo: `Reversal of ${input.transactionId}: ${input.reason}`.slice(0, 500),
    createdBy: input.actorId ?? "system",
    entries: rows.map((entry) => ({
      accountId: entry.accountId,
      direction: entry.direction === "credit" ? "debit" : "credit",
      amountCents: Number(entry.amountCents),
      currency: entry.currency,
    })),
  });
}

export type LedgerSearchRow = {
  id: string;
  type: string;
  reference: string | null;
  memo: string | null;
  createdBy: string | null;
  createdAt: string;
  entries: Array<{
    id: string;
    accountId: string;
    ownerType: string;
    ownerId: string;
    kind: string;
    direction: string;
    amountCents: number;
    currency: string;
  }>;
};

export async function searchLedger(
  exec: Executor,
  opts: { search?: string; type?: string; limit?: number; offset?: number } = {},
): Promise<{ rows: LedgerSearchRow[]; total: number }> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const clauses: SQL[] = [];
  if (opts.type) clauses.push(sql`${ledgerTransactions.type} = ${opts.type}`);
  if (opts.search?.trim()) {
    const needle = `%${opts.search.trim()}%`;
    clauses.push(
      sql`(${ledgerTransactions.reference} ilike ${needle} or ${ledgerTransactions.memo} ilike ${needle} or ${ledgerTransactions.id} ilike ${needle} or ${ledgerTransactions.idempotencyKey} ilike ${needle})`,
    );
  }
  const where = clauses.length ? and(...clauses) : undefined;

  const txRows = await exec
    .select()
    .from(ledgerTransactions)
    .where(where)
    .orderBy(desc(ledgerTransactions.createdAt))
    .limit(limit)
    .offset(offset);
  const countRows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(ledgerTransactions)
    .where(where);

  const ids = txRows.map((row) => row.id);
  const entryRows = ids.length
    ? await exec
        .select({
          entries: ledgerEntries,
          ownerType: accounts.ownerType,
          ownerId: accounts.ownerId,
          kind: accounts.kind,
        })
        .from(ledgerEntries)
        .innerJoin(accounts, eq(accounts.id, ledgerEntries.accountId))
        .where(inArray(ledgerEntries.transactionId, ids))
    : [];

  const byTx = new Map<string, LedgerSearchRow["entries"]>();
  for (const row of entryRows) {
    const list = byTx.get(row.entries.transactionId) ?? [];
    list.push({
      id: row.entries.id,
      accountId: row.entries.accountId,
      ownerType: row.ownerType,
      ownerId: row.ownerId,
      kind: row.kind,
      direction: row.entries.direction,
      amountCents: Number(row.entries.amountCents),
      currency: row.entries.currency,
    });
    byTx.set(row.entries.transactionId, list);
  }

  return {
    rows: txRows.map((row) => ({
      id: row.id,
      type: row.type,
      reference: row.reference,
      memo: row.memo,
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
      entries: byTx.get(row.id) ?? [],
    })),
    total: Number(countRows[0]?.count ?? 0),
  };
}

export async function ledgerStats(exec: Executor) {
  const rows = await queryRows<{
    transactions: string | number;
    credits: string | number;
    imbalance: string | number;
  }>(exec, sql`
    select
      (select count(*) from ledger_transactions) as transactions,
      (select coalesce(sum(amount_cents), 0) from ledger_entries where direction = 'credit') as credits,
      (select coalesce(
         sum(case when direction = 'credit' then amount_cents else -amount_cents end), 0
       ) from ledger_entries) as imbalance
  `);

  const row = rows[0];
  return {
    transactions: Number(row?.transactions ?? 0),
    creditedCents: Number(row?.credits ?? 0),
    imbalanceCents: Number(row?.imbalance ?? 0),
  };
}
