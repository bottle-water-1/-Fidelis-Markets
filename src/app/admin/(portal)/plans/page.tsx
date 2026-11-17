import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllPlansAdmin } from "@/lib/plans";
import { formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Plans" };

export default async function AdminPlansPage() {
  await requireStaff();
  const db = await getDb();
  const plans = await listAllPlansAdmin(db);
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Investment plans</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Plan catalog</h1><p className="mt-1 text-[0.85rem] text-muted">Manage demo investment plan offerings and visibility.</p></div>
      <Card><CardHeader title="Plans" subtitle={`${plans.length} configured`} /><CardBody className="px-0 pb-0">{plans.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">No plans configured. Seed or create plans to enable subscriptions.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left"><thead><tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted"><th className="px-5 py-2.5">Name</th><th className="px-3 py-2.5">Category</th><th className="px-3 py-2.5">Range</th><th className="px-3 py-2.5">Duration</th><th className="px-3 py-2.5">ROI</th><th className="px-3 py-2.5">Payout</th><th className="px-5 py-2.5">Status</th></tr></thead><tbody className="divide-y divide-line/60">{plans.map((p)=>(<tr key={p.id}><td className="px-5 py-3 text-[0.8rem] font-semibold text-white">{p.name}</td><td className="px-3 py-3 text-[0.74rem] text-muted capitalize">{p.category.replace('_',' ')}</td><td className="px-3 py-3 text-[0.74rem] text-soft tabular">{formatMoney(p.minAmountCents)} – {formatMoney(p.maxAmountCents)}</td><td className="px-3 py-3 text-[0.74rem] text-muted">{p.durationDays} days</td><td className="px-3 py-3 text-[0.74rem] text-teal font-semibold">{p.roiPct}%</td><td className="px-3 py-3 text-[0.74rem] text-muted capitalize">{p.payoutCadence}</td><td className="px-5 py-3"><Badge tone={p.active?'teal':'neutral'}>{p.active?'Active':'Inactive'}</Badge></td></tr>))}</tbody></table></div>}</CardBody></Card>
    </div>
  );
}
