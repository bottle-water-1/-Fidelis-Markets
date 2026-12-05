import type { Metadata } from "next";
import {
  PublicFeatureCard,
  PublicPage,
  PublicSection,
} from "@/components/marketing/public-page";
import { getDb } from "@/lib/db";
import { listPlans, type Plan } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plans",
  description: "Review the currently published Fidelis Markets plan terms.",
};

const CATEGORY_LABELS: Record<string, string> = {
  crypto: "Cryptocurrency",
  stock: "Stocks",
  real_estate: "Real estate",
  other: "Other",
};

const CADENCE_LABELS: Record<string, string> = {
  end: "At term end",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <article className="rounded-2xl border border-line bg-panel/50 p-5 transition-colors hover:border-brand/40">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-brand-soft">
            {CATEGORY_LABELS[plan.category] ?? plan.category}
          </p>
          <h3 className="mt-1 break-words font-display text-lg font-bold text-fg">{plan.name}</h3>
        </div>
        <span className="shrink-0 rounded-lg border border-teal/25 bg-teal/10 px-2.5 py-1 text-[0.72rem] font-semibold text-teal">
          {plan.roiPct}%
        </span>
      </div>
      {plan.description && (
        <p className="mt-3 break-words text-[0.8rem] leading-relaxed text-muted">{plan.description}</p>
      )}
      <dl className="mt-4 grid gap-2 text-[0.76rem]">
        <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-2">
          <dt className="shrink-0 text-muted">Funding range</dt>
          <dd className="break-words text-right font-medium text-fg">
            {money(plan.minAmountCents)} – {money(plan.maxAmountCents)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-muted">Term</dt>
          <dd className="break-words text-right font-medium text-fg">{plan.durationDays} days</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-muted">Payout</dt>
          <dd className="break-words text-right font-medium text-fg">
            {CADENCE_LABELS[plan.payoutCadence] ?? plan.payoutCadence}
          </dd>
        </div>
      </dl>
    </article>
  );
}

export default async function PlansPage() {
  const db = await getDb();
  const plans = await listPlans(db, { activeOnly: true });
  const categories = Array.from(new Set(plans.map((plan) => plan.category)));

  return (
    <PublicPage
      eyebrow="Plans"
      title="Published plans"
      description="Review the active plan catalogue, including funding ranges, terms and payout schedules, before opening an account."
      actions={[{ label: "Open an account", href: "/register" }]}
    >
      <PublicSection
        eyebrow="Catalogue"
        title="Active plan terms"
        description="This catalogue reflects the plans currently marked active in the platform."
      >
        {plans.length === 0 ? (
          <PublicFeatureCard
            title="No active plans"
            description="Published plans will appear here as soon as the catalogue is updated."
            icon="ClipboardList"
          />
        ) : (
          <div className="space-y-10">
            {categories.map((category) => (
              <div key={category}>
                <h3 className="font-display text-lg font-bold text-fg">
                  {CATEGORY_LABELS[category] ?? category}
                </h3>
                <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {plans
                    .filter((plan) => plan.category === category)
                    .map((plan) => (
                      <PlanCard key={plan.id} plan={plan} />
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </PublicSection>
    </PublicPage>
  );
}
