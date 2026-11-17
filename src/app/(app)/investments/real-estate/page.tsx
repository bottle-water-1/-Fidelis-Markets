import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DemoNotice } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PlanCard } from "@/components/app/plan-card";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listPlans } from "@/lib/plans";

export const metadata: Metadata = { title: "Real Estate Plans" };

export default async function RealEstatePlansPage() {
  await requireUser("/investments/real-estate");
  const db = await getDb();
  const plans = await listPlans(db, { category: "real_estate", activeOnly: true });

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="brand">Real Estate</Badge>
          <h1 className="mt-3 font-display text-[1.7rem] font-extrabold text-white">Real estate investment plans</h1>
          <p className="mt-1 text-[0.85rem] text-muted">Compare simulated property plans and estimate illustrative returns.</p>
        </div>
        <ButtonLink href="/investments" variant="secondary" size="md">
          <Icon name="Layers" size={16} /> All plans
        </ButtonLink>
      </div>
      <DemoNotice compact />
      {plans.length === 0 ? (
        <EmptyState icon="Layers" title="No real estate plans available" description="Browse all plans to see other demo opportunities." action={{ label: "View all plans", href: "/investments" }} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => <PlanCard key={plan.id} plan={plan} />)}
        </div>
      )}
    </div>
  );
}
