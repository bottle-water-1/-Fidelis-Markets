import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getReferralSummary, referralTier } from "@/lib/referrals";
import { formatDateTime, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Referral Program" };

export default async function ReferralsPage() {
  const user = await requireUser("/referrals");
  const db = await getDb();
  const summary = await getReferralSummary(db, user.id);
  const refId = (user as any).username || user.email.split("@")[0];
  const link = `https://fidelismarkets.com/register?ref=${encodeURIComponent(refId)}`;
  const tiers = [referralTier(0), referralTier(10), referralTier(25), referralTier(50), referralTier(100)];
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Growth & rewards</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Referral program</h1><p className="mt-1 text-[0.85rem] text-muted">Invite friends and earn demo referral rewards as your tier grows.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total referrals" value={String(summary.totalReferrals)} icon={<Icon name="Users" size={17}/>} /><Stat label="Total earnings" value={formatMoney(summary.totalEarningsCents)} tone="up" icon={<Icon name="Gift" size={17}/>} /><Stat label="Your tier" value={summary.tier} sub={`${summary.rate}% commission`} tone="gold" icon={<Icon name="Sparkles" size={17}/>} /><Stat label="Referral ID" value={refId} icon={<Icon name="Copy" size={17}/>} /></div>
      <Card><CardHeader title="Your referral link" subtitle="Share to attribute sign-ups (demo)" /><CardBody><div className="rounded-xl border border-line bg-ink-2/50 p-3 text-[0.78rem] text-soft break-all">{link}</div><p className="mt-2 text-[0.68rem] text-muted">Referral attribution/earnings are simulated in this demo environment.</p></CardBody></Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader title="Referral tiers" /><CardBody className="space-y-2">{[
          {name:"Starter",range:"0–9",rate:"5%"},{name:"Bronze",range:"10–24",rate:"7%"},{name:"Silver",range:"25–49",rate:"10%"},{name:"Gold",range:"50–99",rate:"12%"},{name:"Elite",range:"100+",rate:"15%"},
        ].map((t)=>(<div key={t.name} className="flex items-center justify-between rounded-lg border border-line bg-ink-2/40 px-3 py-2"><span className="text-[0.78rem] font-semibold text-white">{t.name} <span className="font-normal text-muted">({t.range})</span></span><span className="text-[0.76rem] font-semibold text-brand-soft">{t.rate}</span></div>))}</CardBody></Card>
        <Card><CardHeader title="My referrals" /><CardBody className="px-0 pb-0">{summary.referrals.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">No referrals yet. Share your link to get started.</p>:<div className="divide-y divide-line/60">{summary.referrals.map((r:any)=>(<div key={r.id} className="flex items-center justify-between px-5 py-2.5"><div><p className="text-[0.78rem] font-semibold text-white">{r.displayName}</p><p className="text-[0.66rem] text-muted">{r.email}</p></div><span className="text-[0.66rem] text-muted">{formatDateTime(r.joinedAt)}</span></div>))}</div>}</CardBody></Card>
      </div>
    </div>
  );
}
