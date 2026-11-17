import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listBotProducts, listUserBotSubscriptions } from "@/lib/bots";
import { formatMoney } from "@/lib/utils";
import { BotSubscribeForm } from "@/components/app/bot-subscribe-form";

export const metadata: Metadata = { title: "AI Trading Bots" };

export default async function BotsPage() {
  const user = await requireUser("/trade/bots");
  const db = await getDb();
  const products = (await listBotProducts(db, "bot")).map((p:any)=>({ ...p, minInvestmentCents:Number(p.minInvestmentCents), maxInvestmentCents:Number(p.maxInvestmentCents), priceMonthlyCents:Number(p.priceMonthlyCents) }));
  const subs = await listUserBotSubscriptions(db, user.id);
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">AI Trading Bots</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Trading bots</h1><p className="mt-1 text-[0.85rem] text-muted">Subscribe to simulated AI trading bots. Performance figures are illustrative demo data.</p></div>
      <Card><CardHeader title="Available trading bots" subtitle={`${products.length} products`} /><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{products.length===0?<p className="text-[0.82rem] text-muted">No bots available.</p>:products.map((p:any)=>(<div key={p.id} className="rounded-xl border border-line bg-ink-2/40 p-4"><div className="flex items-start justify-between gap-2"><div><p className="text-[0.88rem] font-bold text-white">{p.name}</p><p className="text-[0.7rem] text-muted capitalize">{p.category} · {p.durationDays} days</p></div><Badge tone="teal">{p.successRatePct}%</Badge></div>{p.description && <p className="mt-2 text-[0.74rem] text-muted">{p.description}</p>}<div className="mt-2 space-y-1 text-[0.72rem] text-muted"><div className="flex justify-between"><span>Daily profit</span><span className="text-soft">{p.dailyProfitPct}%</span></div><div className="flex justify-between"><span>Range</span><span className="text-soft">{formatMoney(p.minInvestmentCents)}–{formatMoney(p.maxInvestmentCents)}</span></div>{p.pairs && <div className="flex justify-between"><span>Pairs</span><span className="text-soft text-right">{p.pairs}</span></div>}</div><div className="mt-3"><BotSubscribeForm productId={p.id} min={p.minInvestmentCents/100} /></div></div>))}</CardBody></Card>
      <Card><CardHeader title="My bot subscriptions" /><CardBody className="px-0 pb-0">{subs.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">No active bot subscriptions.</p>:<div className="divide-y divide-line/60">{subs.map((s)=>(<div key={s.id} className="px-5 py-3 flex items-center justify-between"><div><p className="text-[0.8rem] font-semibold text-white">{s.name||'Bot'}</p><p className="text-[0.68rem] text-muted">{formatMoney(s.amountCents)} · {s.status}</p></div><Badge tone={s.status==='active'?'teal':'neutral'}>{s.status}</Badge></div>))}</div>}</CardBody></Card>
    </div>
  );
}
