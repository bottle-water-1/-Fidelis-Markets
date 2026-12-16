import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";
import { cn, formatDateTime, formatMoney, transactionTypeLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Transactions" };

const META: Record<string, { icon: string; tone: string }> = {
  demo_credit: { icon: "Sparkles", tone: "text-teal" },
  deposit: { icon: "ArrowDownToLine", tone: "text-teal" },
  withdrawal: { icon: "ArrowUpFromLine", tone: "text-rose" },
  withdrawal_hold: { icon: "Lock", tone: "text-gold" },
  withdrawal_refund: { icon: "ArrowDownToLine", tone: "text-teal" },
  transfer: { icon: "Send", tone: "text-brand-soft" },
  trade_close: { icon: "CheckCircle2", tone: "text-teal" },
  plan_investment: { icon: "Layers", tone: "text-gold" },
  plan_payout: { icon: "Gift", tone: "text-teal" },
  fee: { icon: "Receipt", tone: "text-rose" },
};

export default async function TransactionsPage() {
  const user = await requireUser("/transactions");
  const db = await getDb();
  const [transactions, balance] = await Promise.all([
    listUserTransactions(db, user.id, 100),
    userCashBalanceCents(db, user.id),
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Ledger</Badge>
            <Badge tone="neutral">{transactions.length} postings</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
            Transaction history
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            A read-only view of your cash account ledger. Every balance change is a balanced posting.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-ink-2/70 px-4 py-3 text-right">
          <p className="text-[0.62rem] uppercase tracking-[0.14em] text-muted">Available balance</p>
          <p className="tabular text-[1.05rem] font-extrabold text-fg">{formatMoney(balance)}</p>
        </div>
      </div>

      <Card>
        <CardHeader title="All activity" subtitle="Most recent first" />
        <CardBody className="px-0 pb-0">
          {transactions.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <Icon name="Receipt" size={22} className="mx-auto text-muted" />
              <p className="mt-3 text-[0.9rem] font-semibold text-fg">No transactions yet</p>
              <p className="mt-1 text-[0.78rem] text-muted">Deposits, transfers and trades will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-line/70">
              {transactions.map((tx) => {
                const meta = META[tx.type] ?? { icon: "Receipt", tone: "text-soft" };
                const positive = tx.amountCents >= 0;
                return (
                  <div key={tx.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-ink-2/70">
                      <Icon name={meta.icon} size={16} className={meta.tone} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[0.82rem] font-semibold text-fg">{transactionTypeLabel(tx.type)}</p>
                      <p className="break-words text-[0.68rem] text-muted">
                        {formatDateTime(tx.createdAt)} · {tx.reference ?? tx.memo ?? "—"}
                      </p>
                    </div>
                    <p className={cn("shrink-0 tabular text-[0.82rem] font-bold", positive ? "text-teal" : "text-rose")}>
                      {positive ? "+" : "−"}{formatMoney(Math.abs(tx.amountCents))}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
