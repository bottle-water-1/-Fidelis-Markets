import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  demoAccounts,
  demoTrades,
  ledgerTransactions,
  type DemoAccountRow,
  type DemoTradeRow,
} from "@/db/schema";
import type { Db, Executor } from "@/db/client";
import {
  assertSufficientFunds,
  ensurePlatformAccount,
  ensureUserAccount,
  LedgerError,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";
import { INSTRUMENTS, quoteFor, type Instrument } from "@/lib/market";

export type DemoAccount = {
  userId: string;
  balanceCents: number;
  currency: string;
  updatedAt: string;
};

export type DemoTrade = {
  id: string;
  userId: string;
  symbol: string;
  assetName: string;
  direction: "buy" | "sell";
  amountCents: number;
  leverage: number;
  durationSeconds: number;
  entryPrice: string;
  exitPrice: string | null;
  status: "open" | "won" | "lost" | "closed";
  payoutCents: number;
  profitCents: number;
  openedAt: string;
  expiresAt: string;
  closedAt: string | null;
};

export class DemoTradeError extends Error {
  code: "not_found" | "invalid" | "insufficient_funds" | "not_open";
  constructor(code: DemoTradeError["code"], message: string) {
    super(message);
    this.name = "DemoTradeError";
    this.code = code;
  }
}

function mapAccount(row: DemoAccountRow): DemoAccount {
  return {
    userId: row.userId,
    balanceCents: Number(row.balanceCents),
    currency: row.currency,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapTrade(row: DemoTradeRow): DemoTrade {
  return {
    id: row.id,
    userId: row.userId,
    symbol: row.symbol,
    assetName: row.assetName,
    direction: row.direction as "buy" | "sell",
    amountCents: Number(row.amountCents),
    leverage: row.leverage,
    durationSeconds: row.durationSeconds,
    entryPrice: row.entryPrice,
    exitPrice: row.exitPrice,
    status: row.status as DemoTrade["status"],
    payoutCents: Number(row.payoutCents),
    profitCents: Number(row.profitCents),
    openedAt: row.openedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
  };
}

function findInstrument(symbol: string): Instrument | null {
  return INSTRUMENTS.find((i) => i.symbol === symbol) ?? null;
}

function priceFor(symbol: string, at: Date): number {
  const instrument = findInstrument(symbol);
  if (!instrument) return 0;
  return quoteFor(instrument, at.getTime()).price;
}

export async function ensureDemoAccount(db: Db, userId: string): Promise<DemoAccount> {
  const existing = await db
    .select()
    .from(demoAccounts)
    .where(eq(demoAccounts.userId, userId))
    .limit(1);
  if (existing[0]) return mapAccount(existing[0]);
  await db.insert(demoAccounts).values({ userId, balanceCents: 10_000_000, currency: "USD" });
  const created = await db.select().from(demoAccounts).where(eq(demoAccounts.userId, userId)).limit(1);
  return mapAccount(created[0]!);
}

export async function resetDemoAccount(db: Db, userId: string): Promise<DemoAccount> {
  await ensureDemoAccount(db, userId);
  await db
    .update(demoAccounts)
    .set({ balanceCents: 10_000_000, updatedAt: new Date() })
    .where(eq(demoAccounts.userId, userId));
  const row = await db.select().from(demoAccounts).where(eq(demoAccounts.userId, userId)).limit(1);
  return mapAccount(row[0]!);
}

export async function getDemoAccount(exec: Executor, userId: string): Promise<DemoAccount | null> {
  const rows = await exec.select().from(demoAccounts).where(eq(demoAccounts.userId, userId)).limit(1);
  return rows[0] ? mapAccount(rows[0]) : null;
}

async function hasStakePosting(exec: Executor, tradeId: string) {
  const rows = await exec
    .select({ id: ledgerTransactions.id })
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.idempotencyKey, `trade:stake:${tradeId}`))
    .limit(1);
  return Boolean(rows[0]);
}

async function postTradePayout(
  exec: Executor,
  trade: { id: string; userId: string },
  payoutCents: number,
  at: Date,
) {
  const cash = await ensureUserAccount(exec, trade.userId, "cash");
  const clearing = await ensurePlatformAccount(exec, "clearing");
  await postTransaction(exec as Executor, {
    type: "trade_settlement",
    idempotencyKey: `trade:payout:${trade.id}`,
    reference: `TRADE-${trade.id.slice(0, 8).toUpperCase()}`,
    memo: "Trade settlement",
    createdBy: "system",
    createdAt: at,
    entries: [
      { accountId: clearing, direction: "debit", amountCents: payoutCents },
      { accountId: cash, direction: "credit", amountCents: payoutCents },
    ],
  });
}

function settleOutcome(trade: DemoTradeRow, now: Date) {
  const exit = priceFor(trade.symbol, trade.expiresAt);
  const entry = Number(trade.entryPrice);
  const amount = Number(trade.amountCents);
  const up = exit > entry;
  const down = exit < entry;
  const win =
    (trade.direction === "buy" && up) || (trade.direction === "sell" && down);
  const loss =
    (trade.direction === "buy" && down) || (trade.direction === "sell" && up);

  // Demo payout model: win pays 85% of stake * leverage factor (capped), loss loses stake, flat returns stake.
  let profitCents = 0;
  let payoutCents = amount;
  let status: "won" | "lost" | "closed" = "closed";
  if (win) {
    profitCents = Math.round(amount * 0.85 * Math.min(trade.leverage, 10));
    payoutCents = amount + profitCents;
    status = "won";
  } else if (loss) {
    profitCents = -amount;
    payoutCents = 0;
    status = "lost";
  } else {
    profitCents = 0;
    payoutCents = amount;
    status = "closed";
  }

  return {
    exitPrice: String(exit),
    profitCents,
    payoutCents,
    status,
    closedAt: now,
  };
}

export async function settleExpiredTrades(db: Db, userId: string): Promise<number> {
  const now = new Date();
  const open = await db
    .select()
    .from(demoTrades)
    .where(
      and(
        eq(demoTrades.userId, userId),
        eq(demoTrades.status, "open"),
        sql`${demoTrades.expiresAt} <= ${now}`,
      ),
    );
  let settled = 0;
  for (const trade of open) {
    const outcome = settleOutcome(trade, now);
    let applied = false;
    await db.transaction(async (tx) => {
      const exec = tx as unknown as Executor;
      const current = await tx
        .select({ status: demoTrades.status })
        .from(demoTrades)
        .where(eq(demoTrades.id, trade.id))
        .limit(1);
      if (current[0]?.status !== "open") return;

      // Older trade rows were never backed by a ledger stake. Close them as
      // history rather than crediting cash that was never debited.
      const backed = await hasStakePosting(exec, trade.id);
      const settledOutcome = backed
        ? outcome
        : { ...outcome, status: "closed" as const, profitCents: 0, payoutCents: 0 };

      await tx
        .update(demoTrades)
        .set({
          status: settledOutcome.status,
          exitPrice: settledOutcome.exitPrice,
          profitCents: settledOutcome.profitCents,
          payoutCents: settledOutcome.payoutCents,
          closedAt: settledOutcome.closedAt,
        })
        .where(eq(demoTrades.id, trade.id));
      if (backed && settledOutcome.payoutCents > 0) {
        await postTradePayout(exec, trade, settledOutcome.payoutCents, settledOutcome.closedAt);
      }
      applied = true;
    });
    if (applied) settled += 1;
  }
  return settled;
}

export async function placeDemoTrade(
  db: Db,
  input: {
    userId: string;
    symbol: string;
    direction: "buy" | "sell";
    amountCents: number;
    leverage: number;
    durationSeconds: number;
  },
): Promise<DemoTrade> {
  const instrument = findInstrument(input.symbol);
  if (!instrument) throw new DemoTradeError("invalid", "Unknown trading instrument.");
  if (input.amountCents < 10_00 || input.amountCents > 25_000_00) {
    throw new DemoTradeError("invalid", "Trade amount must be between $10.00 and $25,000.00.");
  }
  if (![60, 300, 900, 1800, 3600].includes(input.durationSeconds)) {
    throw new DemoTradeError("invalid", "Select a valid trade duration.");
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.durationSeconds * 1000);
  const entry = priceFor(input.symbol, now);
  const id = crypto.randomUUID();

  await db.transaction(async (tx) => {
    const exec = tx as unknown as Executor;
    const cash = await ensureUserAccount(exec, input.userId, "cash");
    const clearing = await ensurePlatformAccount(exec, "clearing");
    const balance = await userCashBalanceCents(exec, input.userId);
    try {
      assertSufficientFunds(balance, input.amountCents);
    } catch (error) {
      if (error instanceof LedgerError && error.code === "insufficient_funds") {
        throw new DemoTradeError("insufficient_funds", "Insufficient trading balance.");
      }
      throw error;
    }
    await postTransaction(exec, {
      type: "trade_stake",
      idempotencyKey: `trade:stake:${id}`,
      reference: `TRADE-${id.slice(0, 8).toUpperCase()}`,
      memo: "Trade stake",
      createdBy: input.userId,
      createdAt: now,
      entries: [
        { accountId: cash, direction: "debit", amountCents: input.amountCents },
        { accountId: clearing, direction: "credit", amountCents: input.amountCents },
      ],
    });
    await tx.insert(demoTrades).values({
      id,
      userId: input.userId,
      symbol: instrument.symbol,
      assetName: instrument.name,
      direction: input.direction,
      amountCents: input.amountCents,
      leverage: input.leverage,
      durationSeconds: input.durationSeconds,
      entryPrice: String(entry),
      status: "open",
      payoutCents: 0,
      profitCents: 0,
      openedAt: now,
      expiresAt,
    });
  });

  const row = await db.select().from(demoTrades).where(eq(demoTrades.id, id)).limit(1);
  if (!row[0]) throw new DemoTradeError("not_found", "Trade not created.");
  return mapTrade(row[0]);
}

/**
 * Admin-entered trade. The stake is debited by `placeDemoTrade`; this
 * function immediately records an explicitly chosen outcome and credits the
 * payout.
 */
export async function placeAdminDemoTrade(
  db: Db,
  input: {
    userId: string;
    symbol: string;
    direction: "buy" | "sell";
    amountCents: number;
    leverage: number;
    durationSeconds: number;
    outcome: "win" | "loss";
  },
): Promise<DemoTrade> {
  const trade = await placeDemoTrade(db, {
    userId: input.userId,
    symbol: input.symbol,
    direction: input.direction,
    amountCents: input.amountCents,
    leverage: input.leverage,
    durationSeconds: input.durationSeconds,
  });

  const now = new Date();
  const entry = Number(trade.entryPrice);
  const favourable = input.outcome === "win";
  const priceFactor = favourable ? 1.02 : 0.98;
  const exit = trade.direction === "buy" ? entry * priceFactor : entry / priceFactor;
  const exitPrice = String(Number(exit.toFixed(8)));

  const profitCents =
    input.outcome === "win"
      ? Math.round(input.amountCents * 0.85 * Math.min(input.leverage, 10))
      : -input.amountCents;
  const payoutCents = input.outcome === "win" ? input.amountCents + profitCents : 0;
  const status = input.outcome === "win" ? "won" : "lost";

  await db.transaction(async (tx) => {
    const exec = tx as unknown as Executor;
    const current = await tx
      .select({ status: demoTrades.status })
      .from(demoTrades)
      .where(eq(demoTrades.id, trade.id))
      .limit(1);
    if (current[0]?.status !== "open") {
      throw new DemoTradeError("not_open", "Trade is no longer open.");
    }
    await tx
      .update(demoTrades)
      .set({
        status,
        exitPrice,
        profitCents,
        payoutCents,
        closedAt: now,
      })
      .where(eq(demoTrades.id, trade.id));
    if (payoutCents > 0 && (await hasStakePosting(exec, trade.id))) {
      await postTradePayout(exec, trade, payoutCents, now);
    }
  });

  const row = await db.select().from(demoTrades).where(eq(demoTrades.id, trade.id)).limit(1);
  if (!row[0]) throw new DemoTradeError("not_found", "Trade not found.");
  return mapTrade(row[0]);
}

export async function listDemoTrades(
  db: Db,
  userId: string,
  limit = 50,
): Promise<DemoTrade[]> {
  await settleExpiredTrades(db, userId);
  const rows = await db
    .select()
    .from(demoTrades)
    .where(eq(demoTrades.userId, userId))
    .orderBy(desc(demoTrades.openedAt))
    .limit(limit);
  return rows.map(mapTrade);
}

export async function demoStats(db: Db, userId: string) {
  await settleExpiredTrades(db, userId);
  const trades = await db.select().from(demoTrades).where(eq(demoTrades.userId, userId));
  const total = trades.length;
  const closed = trades.filter((t) => t.status !== "open");
  const wins = trades.filter((t) => t.status === "won").length;
  const losses = trades.filter((t) => t.status === "lost").length;
  const active = trades.filter((t) => t.status === "open").length;
  const pnl = closed.reduce((sum, t) => sum + Number(t.profitCents), 0);
  const winRate = closed.length ? Math.round((wins / closed.length) * 100) : 0;
  return { total, wins, losses, active, pnlCents: pnl, winRate };
}

export async function listAllDemoTrades(db: Db, limit = 100): Promise<(DemoTrade & { userEmail?: string })[]> {
  const rows = await db.select().from(demoTrades).orderBy(desc(demoTrades.openedAt)).limit(limit);
  return rows.map(mapTrade);
}
