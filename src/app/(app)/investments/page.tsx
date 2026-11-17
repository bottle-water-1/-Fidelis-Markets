import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DemoNotice } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Tabs } from "@/components/ui/tabs";
import { PlanCard } from "@/components/app/plan-card";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listPlans, type Plan } from "@/lib/plans";

export const metadata: Metadata = { title: "Investment Plans" };

const CATEGORIES = [
  { key: "crypto", label: "Cryptocurrency" },
  { key: "stock", label: "Stock Market" },
  { key: "real_estate", label: "Real Estate" },
  { key: "other", label: "Other Plans" },
] as const;

function PlanGrid({ plans, emptyTitle }: { plans: Plan[]; emptyTitle: string }) {
  if (plans.length === 0) {
    return <EmptyState icon="Layers" title={emptyTitle} description="Check another category or browse all available plans." />;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {plans.map((plan) => <PlanCard key={plan.id} plan={plan} />)}
    </div>
  );
}

export default async function InvestmentPlansPage() {
  await requireUser("/investments");
  const db = await getDb();
  const plans = await listPlans(db, { activeOnly: true });
  const groups = CATEGORIES.map((category) => ({
    ...category,
    plans: plans.filter((plan) => plan.category === category.key),
  })).filter((group) => group.plans.length > 0);

  const tabs = [
    {
      id: "all",
      label: <>All plans <span className="ml-1 text-muted">({plans.length})</span></>,
      content: <PlanGrid plans={plans} emptyTitle="No plans available right now" />,
    },
    ...groups.map((group) => ({
      id: group.key,
      label: <>{group.label} <span className="ml-1 text-muted">({group.plans.length})</span></>,
      content: <PlanGrid plans={group.plans} emptyTitle={`No ${group.label.toLowerCase()} plans available`} />,
    })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="brand">Portfolio & investments</Badge>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Investment plans
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            Compare demo plans, estimate illustrative returns and subscribe with simulated funds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/investments/portfolio" variant="secondary" size="md">
            <Icon name="PieChart" size={16} /> My Portfolio
          </ButtonLink>
          <ButtonLink href="/investments/performance" variant="outline" size="md">
            <Icon name="LineChart" size={16} /> Performance
          </ButtonLink>
        </div>
      </div>

      <DemoNotice />
      <Tabs items={tabs} ariaLabel="Investment plan categories" />

      <p className="text-[0.68rem] text-muted/70">
        Plan returns and payout estimates are illustrative demo configuration. Capital shown is virtual and no financial product is offered.
      </p>
    </div>
  );
}
