import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { referrals, referralEvents } from "@/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Referrals" };

export default async function AdminReferralsPage() {
  await requireStaff();
  const db = await getDb();
  const [counts] = await db.select({ total: sql<number>`count(*)::int` }).from(referrals);
  const [earn] = await db.select({ sum: sql<string|number>`coalesce(sum(${referralEvents.amountCents}),0)` }).from(referralEvents);
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Growth & rewards</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Referral program</h1><p className="mt-1 text-[0.85rem] text-muted">Monitor referral attribution and reward events (demo).</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><Stat label="Total referrals" value={String(Number(counts?.total||0))} icon={<Icon name="Users" size={17}/>} /><Stat label="Accrued rewards" value={formatMoney(Number(earn?.sum||0))} tone="up" icon={<Icon name="Gift" size={17}/>} /><Stat label="Tiers" value="Starter → Elite" sub="5% to 15% (configured)" icon={<Icon name="Sparkles" size={17}/>} /></div>
      <Card><CardHeader title="Tier configuration" subtitle="Demo referral tiers" /><CardBody className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{[{n:'Starter',r:'0–9',c:'5%'},{n:'Bronze',r:'10–24',c:'7%'},{n:'Silver',r:'25–49',c:'10%'},{n:'Gold',r:'50–99',c:'12%'},{n:'Elite',r:'100+',c:'15%'}].map(t=>(<div key={t.n} className="rounded-xl border border-line bg-ink-2/40 p-3"><p className="text-[0.8rem] font-semibold text-white">{t.n}</p><p className="text-[0.7rem] text-muted">{t.r} referrals</p><p className="mt-1 text-[0.76rem] font-semibold text-brand-soft">{t.c}</p></div>))}</CardBody></Card>
    </div>
  );
}
