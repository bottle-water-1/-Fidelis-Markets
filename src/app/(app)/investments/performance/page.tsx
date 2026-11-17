import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserPlanSubscriptions, processMaturedPlanPayouts } from "@/lib/plans";
import { formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Performance History" };

export default async function PerformancePage() {
  const user = await requireUser("/investments/performance");
  const db = await getDb();
  await processMaturedPlanPayouts(db);
  const subs = await listUserPlanSubscriptions(db, user.id);
  const invested = subs.reduce((s, x) => s + x.principalCents, 0);
  const expected = subs.reduce((s, x) => s + x.expectedReturnCents, 0);
  const matured = subs.filter((s) => s.status === "matured");
  const realized = matured.reduce((s, x) => s + x.expectedReturnCents, 0);
  const active = subs.filter((s) => s.status === "active").length;

  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Performance</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Performance history</h1><p className="mt-1 text-[0.85rem] text-muted">Simulated portfolio performance across your investment plans.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Invested capital" value={formatMoney(invested)} icon={<Icon name="Wallet" size={17}/>} />
        <Stat label="Projected returns" value={formatMoney(expected)} tone="up" icon={<Icon name="TrendingUp" size={17}/>} />
        <Stat label="Realized (demo)" value={formatMoney(realized)} tone="up" icon={<Icon name="BadgeCheck" size={17}/>} />
        <Stat label="Active plans" value={String(active)} icon={<Icon name="PieChart" size={17}/>} />
      </div>
      <Card>
        <CardHeader title="Performance breakdown" subtitle="Plan-by-plan summary" />
        <CardBody>
          {subs.length === 0 ? <p className="text-[0.82rem] text-muted">No plan history yet. Subscribe to an investment plan to see performance.</p> : (
            <div className="space-y-3">
              {subs.map((s) => {
                const pct = s.principalCents ? Math.min(100, Math.round((s.expectedReturnCents / s.principalCents) * 100)) : 0;
                return (
                  <div key={s.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                    <div className="flex items-center justify-between gap-3"><div><p className="text-[0.84rem] font-semibold text-white">{s.planName || "Plan"}</p><p className="text-[0.68rem] text-muted capitalize">{s.status} · principal {formatMoney(s.principalCents)}</p></div><p className="text-[0.82rem] font-semibold text-teal">+{formatMoney(s.expectedReturnCents)}</p></div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-3"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(4, pct)}%` }} /></div>
                    <p className="mt-1 text-[0.66rem] text-muted">Projected ROI {pct}% (demo)</p>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
