import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { withTiming } from "@/lib/logger";
import { DEPOSIT_METHOD_LABELS, listUserDeposits, type DepositMethod } from "@/lib/deposits";
import { WITHDRAWAL_METHOD_LABELS, listUserWithdrawals, type WithdrawalMethod } from "@/lib/withdrawals";
import { listUserTransfers } from "@/lib/transfers";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";

export const runtime = "nodejs";

type UnifiedRow = {
  id: string;
  kind: "deposit" | "withdrawal" | "transfer" | "ledger";
  type: string;
  label: string;
  amountCents: number;
  status: string;
  createdAt: string;
  reference: string;
};

/** Ledger postings for deposits/withdrawals are represented by their request rows. */
const LEDGER_MONEY_TYPES = new Set([
  "deposit",
  "withdrawal",
  "withdrawal_hold",
  "withdrawal_refund",
]);

function humanize(type: string): string {
  return type
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function positiveInt(value: string | null, fallback: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(Math.floor(parsed), max);
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const rawType = searchParams.get("type") ?? "all";
  const type = ["deposits", "withdrawals", "others", "all"].includes(rawType)
    ? rawType
    : "all";
  const search = (searchParams.get("search") ?? "").trim().toLowerCase();
  const page = positiveInt(searchParams.get("page"), 1, 100_000);
  const limit = positiveInt(searchParams.get("limit"), 25, 100);

  try {
    const result = await withTiming("transactions.list", { userId: user.id }, async () => {
      const db = await getDb();
      const [deposits, withdrawals, transfers, ledgerRows, balanceCents] = await Promise.all([
        listUserDeposits(db, user.id, 500),
        listUserWithdrawals(db, user.id, 500),
        listUserTransfers(db, user.id, 500),
        listUserTransactions(db, user.id, 500),
        userCashBalanceCents(db, user.id),
      ]);

      const rows: UnifiedRow[] = [];

      if (type === "all" || type === "deposits") {
        for (const deposit of deposits) {
          rows.push({
            id: deposit.id,
            kind: "deposit",
            type: "deposit",
            label: `Deposit — ${DEPOSIT_METHOD_LABELS[deposit.method as DepositMethod] ?? deposit.method}`,
            amountCents: deposit.amountCents,
            status: deposit.status,
            createdAt: deposit.createdAt,
            reference: deposit.reference,
          });
        }
      }

      if (type === "all" || type === "withdrawals") {
        for (const withdrawal of withdrawals) {
          rows.push({
            id: withdrawal.id,
            kind: "withdrawal",
            type: "withdrawal",
            label: `Withdrawal — ${WITHDRAWAL_METHOD_LABELS[withdrawal.method as WithdrawalMethod] ?? withdrawal.method}`,
            amountCents: -withdrawal.amountCents,
            status: withdrawal.status,
            createdAt: withdrawal.createdAt,
            reference: withdrawal.reference,
          });
        }
      }

      if (type === "all" || type === "others") {
        for (const transfer of transfers) {
          const sent = transfer.fromUserId === user.id;
          rows.push({
            id: transfer.id,
            kind: "transfer",
            type: "transfer",
            label: sent ? "Internal transfer sent" : "Internal transfer received",
            amountCents: sent ? -transfer.amountCents : transfer.amountCents,
            status: transfer.status,
            createdAt: transfer.createdAt,
            reference: transfer.reference,
          });
        }
        for (const entry of ledgerRows) {
          if (LEDGER_MONEY_TYPES.has(entry.type)) continue;
          rows.push({
            id: entry.id,
            kind: "ledger",
            type: entry.type,
            label: entry.memo?.trim() || humanize(entry.type),
            amountCents: entry.amountCents,
            status: "completed",
            createdAt: entry.createdAt,
            reference: entry.reference ?? entry.id,
          });
        }
      }

      const filtered = search
        ? rows.filter((row) =>
            `${row.label} ${row.type} ${row.reference}`.toLowerCase().includes(search),
          )
        : rows;

      filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const total = filtered.length;
      const start = (page - 1) * limit;

      return { rows: filtered.slice(start, start + limit), total, balanceCents };
    });

    return NextResponse.json({ ok: true, ...result, page });
  } catch (error) {
    console.error("transactions list failed", error);
    return NextResponse.json({ error: "Could not load your transactions." }, { status: 500 });
  }
}
