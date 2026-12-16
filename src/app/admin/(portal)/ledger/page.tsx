import type { Metadata } from "next";
import Link from "next/link";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Stat } from "@/components/ui/card";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { ledgerStats, searchLedger } from "@/lib/ledger";
import { formatDateTime, formatMoney, transactionTypeLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Ledger" };

export default async function AdminLedgerPage() {
  await requireStaffPermission("ledger.read");
  const db = await getDb();
  const [stats, ledger] = await Promise.all([
    ledgerStats(db),
    searchLedger(db, { limit: 50 }),
  ]);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Finance controls"
        title="Ledger"
        description="Append-only double-entry history. Every money movement appears here with balanced debits and credits."
        badges={<Badge tone={stats.imbalanceCents === 0 ? "teal" : "rose"} dot>
          {stats.imbalanceCents === 0 ? "Balanced" : "Imbalance detected"}
        </Badge>}
        actions={
          <ButtonLink href="/api/admin/ledger/export?format=csv" variant="outline" size="sm">
            <Icon name="Download" size={14} /> Export CSV
          </ButtonLink>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Transactions" value={stats.transactions.toLocaleString()} icon={<Icon name="Receipt" size={17} />} />
        <Stat label="Credits" value={formatMoney(stats.creditedCents)} icon={<Icon name="ArrowDownToLine" size={17} />} />
        <Stat
          label="Imbalance"
          value={formatMoney(stats.imbalanceCents)}
          tone={stats.imbalanceCents === 0 ? "up" : "down"}
          icon={<Icon name="Scale" size={17} />}
        />
      </div>

      <AdminSection
        title="Recent postings"
        subtitle={`${ledger.total} total transactions · newest first`}
        icon={<Icon name="ScrollText" size={16} />}
        bodyClassName="px-0 pb-0"
      >
        {ledger.rows.length === 0 ? (
          <AdminEmpty icon="Receipt" title="No postings yet" description="Ledger transactions will appear here as activity is created." />
        ) : (
          <div className="min-w-0 max-w-full overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[0.76rem]">
              <thead className="border-b border-line/70 text-[0.66rem] uppercase tracking-[0.12em] text-muted">
                <tr>
                  <th className="px-5 py-3">Transaction</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Entries</th>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {ledger.rows.map((row) => (
                  <tr key={row.id} className="text-soft transition-colors hover:bg-white/[0.02]">
                    <td className="px-5 py-3">
                      <Link href={`/admin/ledger?transaction=${row.id}`} className="font-mono text-[0.68rem] text-brand-soft hover:underline">
                        {row.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="px-5 py-3"><Badge tone="neutral">{transactionTypeLabel(row.type)}</Badge></td>
                    <td className="px-5 py-3">
                      <div className="space-y-1">
                        {row.entries.map((entry) => (
                          <div key={entry.id} className="flex items-center gap-2">
                            <span className={entry.direction === "credit" ? "text-teal" : "text-rose"}>
                              {entry.direction === "credit" ? "+" : "−"}
                            </span>
                            <span className="tabular">{formatMoney(entry.amountCents)}</span>
                            <span className="text-muted">{entry.kind} · {entry.ownerId.slice(0, 8)}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-muted">{row.reference ?? "—"}</td>
                    <td className="px-5 py-3 text-muted">{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>
    </div>
  );
}
