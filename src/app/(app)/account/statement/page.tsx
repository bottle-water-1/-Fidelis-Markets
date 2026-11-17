import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";
import { listUserDeposits } from "@/lib/deposits";
import { listUserWithdrawals } from "@/lib/withdrawals";
import { formatDateTime, formatMoney, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Account statement" };

export default async function StatementPage() {
  const user = await requireUser("/account/statement");
  const db = await getDb();
  const [transactions, balance, deposits, withdrawals] = await Promise.all([
    listUserTransactions(db, user.id, 50),
    userCashBalanceCents(db, user.id),
    listUserDeposits(db, user.id, 50),
    listUserWithdrawals(db, user.id, 50),
  ]);

  const totalDeposits = deposits.filter((d) => d.status === "approved").reduce((s, d) => s + d.amountCents, 0);
  const totalWithdrawals = withdrawals.filter((w) => w.status === "approved").reduce((s, w) => s + w.amountCents, 0);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Statement</Badge>
          <Badge tone="gold" dot>Demo</Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
          Account statement
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Summary of balances and recent ledger activity for {user.displayName || user.email}.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Available balance" value={formatMoney(balance)} icon={<Icon name="Wallet" size={17} />} tone="up" />
        <Stat label="Total deposits (approved)" value={formatMoney(totalDeposits)} icon={<Icon name="ArrowDownToLine" size={17} />} />
        <Stat label="Total withdrawals (approved)" value={formatMoney(totalWithdrawals)} icon={<Icon name="ArrowUpFromLine" size={17} />} />
        <Stat label="Ledger entries" value={String(transactions.length)} sub="Recent cash postings" icon={<Icon name="Receipt" size={17} />} />
      </div>

      <Card>
        <CardHeader title="Recent activity" subtitle="Latest 50 cash-account postings" />
        <CardBody className="px-0 pb-0">
          {transactions.length === 0 ? (
            <p className="px-5 pb-6 text-[0.82rem] text-muted">No activity to display.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                    <th className="px-5 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold">Reference</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-5 py-2.5 text-[0.74rem] text-soft">{formatDateTime(tx.createdAt)}</td>
                      <td className="px-3 py-2.5 text-[0.76rem] font-medium text-white">{titleCase(tx.type)}</td>
                      <td className="px-3 py-2.5 text-[0.72rem] text-muted">{tx.reference ?? tx.memo ?? "—"}</td>
                      <td className={`px-5 py-2.5 text-right tabular text-[0.78rem] font-semibold ${tx.amountCents >= 0 ? "text-teal" : "text-rose"}`}>
                        {tx.amountCents >= 0 ? "+" : "−"}{formatMoney(Math.abs(tx.amountCents))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
