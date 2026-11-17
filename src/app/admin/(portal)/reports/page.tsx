import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { users, depositRequests, withdrawalRequests, transfers, kycApplications, planSubscriptions, loanApplications, supportTickets, demoTrades } from "@/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { ledgerStats } from "@/lib/ledger";
import { formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

export default async function AdminReportsPage() {
  await requireStaff();
  const db = await getDb();
  const ledger = await ledgerStats(db);
  const [u] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  const [dep] = await db.select({ n: sql<number>`count(*)::int`, sum: sql<string|number>`coalesce(sum(${depositRequests.amountCents}) filter (where ${depositRequests.status}='approved'),0)` }).from(depositRequests);
  const [wdr] = await db.select({ n: sql<number>`count(*)::int`, sum: sql<string|number>`coalesce(sum(${withdrawalRequests.amountCents}) filter (where ${withdrawalRequests.status}='approved'),0)` }).from(withdrawalRequests);
  const [trf] = await db.select({ n: sql<number>`count(*)::int`, sum: sql<string|number>`coalesce(sum(${transfers.amountCents}),0)` }).from(transfers);
  const [kyc] = await db.select({ pending: sql<number>`count(*) filter (where ${kycApplications.status} in ('submitted','in_review'))::int` }).from(kycApplications);
  const [plans] = await db.select({ n: sql<number>`count(*)::int`, sum: sql<string|number>`coalesce(sum(${planSubscriptions.principalCents}),0)` }).from(planSubscriptions);
  const [loans] = await db.select({ n: sql<number>`count(*)::int`, pending: sql<number>`count(*) filter (where ${loanApplications.status}='pending')::int` }).from(loanApplications);
  const [tickets] = await db.select({ open: sql<number>`count(*) filter (where ${supportTickets.status} in ('open','pending'))::int` }).from(supportTickets);
  const [trades] = await db.select({ n: sql<number>`count(*)::int` }).from(demoTrades);

  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Phase 4 · Reports</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Reports & reconciliation</h1><p className="mt-1 text-[0.85rem] text-muted">Operational summaries, financial totals, and ledger integrity for the demo platform.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Users" value={String(Number(u?.n||0))} icon={<Icon name="Users" size={17}/>} />
        <Stat label="Ledger volume" value={formatMoney(ledger.creditedCents)} sub={ledger.imbalanceCents===0?"Balanced":"Imbalance detected"} tone={ledger.imbalanceCents===0?"up":"down"} icon={<Icon name="Gauge" size={17}/>} />
        <Stat label="Approved deposits" value={formatMoney(Number(dep?.sum||0))} sub={`${Number(dep?.n||0)} requests`} icon={<Icon name="ArrowDownToLine" size={17}/>} />
        <Stat label="Approved withdrawals" value={formatMoney(Number(wdr?.sum||0))} sub={`${Number(wdr?.n||0)} requests`} icon={<Icon name="ArrowUpFromLine" size={17}/>} />
        <Stat label="Internal transfers" value={formatMoney(Number(trf?.sum||0))} sub={`${Number(trf?.n||0)} transfers`} icon={<Icon name="Send" size={17}/>} />
        <Stat label="KYC queue" value={String(Number(kyc?.pending||0))} sub="submitted/in review" tone="gold" icon={<Icon name="Fingerprint" size={17}/>} />
        <Stat label="Plan subscriptions" value={String(Number(plans?.n||0))} sub={`${formatMoney(Number(plans?.sum||0))} invested`} icon={<Icon name="Layers" size={17}/>} />
        <Stat label="Demo trades" value={String(Number(trades?.n||0))} icon={<Icon name="CandlestickChart" size={17}/>} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader title="Operations" /><CardBody className="space-y-2 text-[0.8rem] text-muted"><div className="flex justify-between"><span>Pending loan applications</span><span className="font-semibold text-white">{Number(loans?.pending||0)}</span></div><div className="flex justify-between"><span>Total loan applications</span><span className="font-semibold text-white">{Number(loans?.n||0)}</span></div><div className="flex justify-between"><span>Open support tickets</span><span className="font-semibold text-white">{Number(tickets?.open||0)}</span></div><div className="flex justify-between"><span>Ledger transactions</span><span className="font-semibold text-white">{ledger.transactions.toLocaleString()}</span></div></CardBody></Card>
        <Card><CardHeader title="Hardening & controls (demo)" /><CardBody className="space-y-2 text-[0.78rem] text-muted"><p>• Double-entry ledger with balanced/idempotent postings and immutable history.</p><p>• RBAC enforced server-side; staff 2FA support; separate client/admin sessions (logout on browser close).</p><p>• Rate limiting on sensitive actions; audit logging for privileged/user events.</p><p>• Maker/checker style review flows for KYC, deposits, withdrawals, loans (demo).</p><p>• Reconciliation view reflects derived balances from ledger; exports can be added via CSV endpoints.</p></CardBody></Card>
      </div>
    </div>
  );
}
