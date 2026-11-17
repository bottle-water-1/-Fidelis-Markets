import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listBotProducts, listUserBotSubscriptions } from "@/lib/bots";
import { formatMoney } from "@/lib/utils";
import { BotSubscribeForm } from "@/components/app/bot-subscribe-form";

export const metadata: Metadata = { title: "Signals" };

export default async function SignalsPage() {
  const user = await requireUser("/trade/signals");
  const db = await getDb();
  const products = (await listBotProducts(db, "signal")).map((p:any)=>({ ...p, minInvestmentCents:Number(p.minInvestmentCents), maxInvestmentCents:Number(p.maxInvestmentCents), priceMonthlyCents:Number(p.priceMonthlyCents) }));
  const subs = (await listUserBotSubscriptions(db, user.id)).filter((s:any)=>s.kind==='signal');
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Trading signals</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Signals</h1><p className="mt-1 text-[0.85rem] text-muted">Subscribe to demo signal plans. Feeds and success rates are illustrative.</p></div>
      <Card><CardHeader title="Signal plans" /><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{products.length===0?<p className="text-[0.82rem] text-muted">No signal plans available.</p>:products.map((p:any)=>(<div key={p.id} className="rounded-xl border border-line bg-ink-2/40 p-4"><div className="flex items-start justify-between"><p className="text-[0.88rem] font-bold text-white">{p.name}</p><Badge tone="teal">{p.successRatePct}%</Badge></div>{p.description && <p className="mt-2 text-[0.74rem] text-muted">{p.description}</p>}<p className="mt-2 text-[0.72rem] text-muted">{p.priceMonthlyCents?`${formatMoney(p.priceMonthlyCents)}/mo`:'Included'} · 24/7 demo feed</p><div className="mt-3"><BotSubscribeForm productId={p.id} min={0} label="Subscribe" /></div></div>))}</CardBody></Card>
      <Card><CardHeader title="My signal subscriptions" /><CardBody className="px-0 pb-0">{subs.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">No active signal subscriptions.</p>:<div className="divide-y divide-line/60">{subs.map((s:any)=>(<div key={s.id} className="px-5 py-3 flex items-center justify-between"><div><p className="text-[0.8rem] font-semibold text-white">{s.name}</p><p className="text-[0.68rem] text-muted">{s.status}</p></div><Badge tone={s.status==='active'?'teal':'neutral'}>{s.status}</Badge></div>))}</div>}</CardBody></Card>
    </div>
  );
}
