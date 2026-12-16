import type { Metadata } from "next";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserLoans } from "@/lib/loans";
import { formatDateTime, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Credit History" };
export default async function CreditHistoryPage() {
  const user = await requireUser("/credit/history");
  const db = await getDb();
  const loans = await listUserLoans(db, user.id);
  const approved = loans.filter((l) => l.status === "approved" || l.status === "disbursed").length;
  const pending = loans.filter((l) => l.status === "pending").length;
  const total = loans.reduce((s, l) => s + l.amountCents, 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><Badge tone="brand">Credit history</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-fg">Applied loans</h1><p className="mt-1 text-[0.85rem] text-muted">Track your loan applications and decisions.</p></div><ButtonLink href="/credit/apply" size="md"><Icon name="FileText" size={16}/> Apply for credit</ButtonLink></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Applications" value={String(loans.length)} icon={<Icon name="FileText" size={17}/>} /><Stat label="Approved" value={String(approved)} tone="up" icon={<Icon name="CheckCircle2" size={17}/>} /><Stat label="Pending" value={String(pending)} tone="gold" icon={<Icon name="Clock" size={17}/>} /><Stat label="Total value" value={formatMoney(total)} icon={<Icon name="Banknote" size={17}/>} /></div>
      <Card><CardHeader title="Loan applications" /><CardBody className="px-0 pb-0">{loans.length === 0 ? <div className="px-5 pb-10 text-center"><p className="text-[0.9rem] font-semibold text-fg">No loan applications</p><p className="mt-1 text-[0.78rem] text-muted">Submit an application to see it here.</p></div> : <div className="min-w-0 max-w-full overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted"><th className="px-5 py-2.5">Submitted</th><th className="px-3 py-2.5">Facility</th><th className="px-3 py-2.5 text-right">Amount</th><th className="px-3 py-2.5">Duration</th><th className="px-3 py-2.5">Status</th><th className="px-5 py-2.5">Note</th></tr></thead><tbody className="divide-y divide-line/60">{loans.map((l)=>(<tr key={l.id}><td className="px-5 py-3 text-[0.72rem] text-muted">{formatDateTime(l.createdAt)}</td><td className="px-3 py-3 text-[0.78rem] text-soft">{l.facilityType}</td><td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-fg">{formatMoney(l.amountCents)}</td><td className="px-3 py-3 text-[0.74rem] text-muted">{l.durationMonths} months</td><td className="px-3 py-3"><StatusBadge status={l.status} /></td><td className="px-5 py-3 text-[0.72rem] text-muted">{l.status === "approved" ? "Approved. Funds will be credited when disbursed by the finance team." : l.status === "disbursed" ? "Disbursed to your cash balance." : (l.decisionReason || "—")}</td></tr>))}</tbody></table></div>}</CardBody></Card>
      <p className="text-[0.74rem] text-muted">How it works: after you apply, staff review the request. An approval means the loan was accepted; the amount is added to your available cash balance only when it is disbursed.</p>
    </div>
  );
}
