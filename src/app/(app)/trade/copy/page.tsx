import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listCopyLeaders, listUserCopySubscriptions } from "@/lib/copy-trading";
import { formatMoney } from "@/lib/utils";
import { CopySubscribeForm } from "@/components/app/copy-subscribe-form";
import { CopyStopButton } from "@/components/app/copy-stop-button";

export const metadata: Metadata = { title: "Copy Trading" };

export default async function CopyTradingPage() {
  const user = await requireUser("/trade/copy");
  const db = await getDb();
  try { const { settleActiveEarnings } = await import("@/lib/earnings"); await settleActiveEarnings(db, { userId: user.id }); } catch {}
  const leaders = await listCopyLeaders(db, "approved");
  const subs = await listUserCopySubscriptions(db, user.id);
  const invested = subs.filter(s=>s.status==='active').reduce((a,s)=>a+Number(s.allocationCents),0);
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Copy trading</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-fg">Copy trading</h1><p className="mt-1 text-[0.85rem] text-muted">Follow expert leaders and mirror their strategies from your account. Profit is credited to your balance daily; you can stop copying at any time to return your allocation.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Active copies" value={String(subs.filter(s=>s.status==='active').length)} icon={<Icon name="Copy" size={17}/>} /><Stat label="Total allocated" value={formatMoney(invested)} icon={<Icon name="Wallet" size={17}/>} /><Stat label="Leaders" value={String(leaders.length)} icon={<Icon name="Users" size={17}/>} /><Stat label="Mode" value="Managed" tone="gold" icon={<Icon name="Users" size={17}/>} /></div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader title="Expert leaders" subtitle="Approved leaders available to copy" /><CardBody className="space-y-3">{leaders.length===0?<p className="text-[0.82rem] text-muted">No leaders available yet.</p>:leaders.map((l)=>(<div key={l.id} className="min-w-0 rounded-xl border border-line bg-ink-2/40 p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-[0.88rem] font-bold text-fg">{l.name}</p><p className="break-words text-[0.7rem] text-muted">{l.strategy || "Strategy"} · Risk {l.riskLevel} · Win rate {l.winRatePct}%</p></div><span className="shrink-0"><Badge tone="teal">{l.performancePct}%</Badge></span></div>{l.bio && <p className="mt-2 break-words text-[0.74rem] text-muted">{l.bio}</p>}<p className="mt-2 text-[0.7rem] text-muted">Min allocation {formatMoney(Number(l.minAllocationCents))} · {l.followers} followers</p><div className="mt-3"><CopySubscribeForm leaderId={l.id} min={Number(l.minAllocationCents)/100} /></div></div>))}</CardBody></Card>
        <Card><CardHeader title="My copy subscriptions" /><CardBody className="px-0 pb-0">{subs.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">You are not copying any leaders yet.</p>:<div className="divide-y divide-line/60">{subs.map((s)=>(<div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3"><div className="min-w-0"><p className="break-words text-[0.8rem] font-semibold text-fg">{s.leaderName||"Leader"}</p><p className="text-[0.68rem] text-muted">Allocated {formatMoney(Number(s.allocationCents))} · {s.status}</p></div><div className="flex shrink-0 items-center gap-2">{s.status==='active' ? <CopyStopButton subscriptionId={s.id} /> : null}<Badge tone={s.status==='active'?'teal':'neutral'}>{s.status}</Badge></div></div>))}</div>}</CardBody></Card>
      </div>
    </div>
  );
}
