import type { Metadata } from "next";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserPlanSubscriptions, processMaturedPlanPayouts } from "@/lib/plans";
import { formatDateTime, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "My Portfolio" };

export default async function PortfolioPage() {
  const user = await requireUser("/investments/portfolio");
  const db = await getDb();
  await processMaturedPlanPayouts(db);
  const subs = await listUserPlanSubscriptions(db, user.id);
  const active = subs.filter((s) => s.status === "active");
  const invested = subs.reduce((s, x) => s + x.principalCents, 0);
  const expected = subs.reduce((s, x) => s + x.expectedReturnCents, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="brand">My portfolio</Badge>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white">Investment portfolio</h1>
          <p className="mt-1 text-[0.85rem] text-muted">Your plan subscriptions and simulated returns.</p>
        </div>
        <ButtonLink href="/investments" size="md"><Icon name="Briefcase" size={16}/> Browse plans</ButtonLink>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Active plans" value={String(active.length)} icon={<Icon name="PieChart" size={17}/>} />
        <Stat label="Total invested" value={formatMoney(invested)} icon={<Icon name="Wallet" size={17}/>} />
        <Stat label="Expected returns" value={formatMoney(expected)} tone="up" icon={<Icon name="TrendingUp" size={17}/>} />
        <Stat label="Subscriptions" value={String(subs.length)} icon={<Icon name="Layers" size={17}/>} />
      </div>
      <Card>
        <CardHeader title="Your subscriptions" subtitle="Demo plan packages and payout status" />
        <CardBody className="px-0 pb-0">
          {subs.length === 0 ? (
            <div className="px-5 pb-10 text-center"><p className="text-[0.9rem] font-semibold text-white">No investment plans found</p><p className="mt-1 text-[0.78rem] text-muted">Subscribe to a plan to start building your portfolio.</p><div className="mt-4"><ButtonLink href="/investments" size="sm">Explore plans</ButtonLink></div></div>
          ) : (
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted"><th className="px-5 py-2.5">Plan</th><th className="px-3 py-2.5 text-right">Principal</th><th className="px-3 py-2.5 text-right">Expected return</th><th className="px-3 py-2.5">Matures</th><th className="px-5 py-2.5">Status</th></tr></thead><tbody className="divide-y divide-line/60">{subs.map((s) => (
              <tr key={s.id} className="hover:bg-white/[0.02]"><td className="px-5 py-3"><p className="text-[0.82rem] font-semibold text-white">{s.planName || "Plan"}</p><p className="text-[0.66rem] text-muted capitalize">{(s.category||"").replace("_"," ")} · Started {formatDateTime(s.startedAt)}</p></td><td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-white">{formatMoney(s.principalCents)}</td><td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-teal">{formatMoney(s.expectedReturnCents)}</td><td className="px-3 py-3 text-[0.74rem] text-muted">{formatDateTime(s.maturesAt)}</td><td className="px-5 py-3"><StatusBadge status={s.status} /></td></tr>
            ))}</tbody></table></div>
          )}
        </CardBody>
      </Card>
      <p className="text-[0.68rem] text-muted/70">Demo environment: investments, returns, and payouts are simulated and not real financial products.</p>
    </div>
  );
}
