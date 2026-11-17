import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PlanInvestForm } from "@/components/app/plan-invest-form";
import type { Plan } from "@/lib/plans";
import { formatMoney, titleCase } from "@/lib/utils";

export function PlanCard({ plan }: { plan: Plan }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title={plan.name}
        subtitle={`${titleCase(plan.category)} · ${plan.durationDays}-day term`}
        icon={<Icon name="Layers" size={16} />}
        action={<Badge tone="gold">{plan.roiPct}% ROI</Badge>}
      />
      <CardBody className="flex flex-1 flex-col gap-3">
        {plan.description && (
          <p className="text-[0.76rem] leading-relaxed text-muted">{plan.description}</p>
        )}
        <div className="grid grid-cols-2 gap-2 text-[0.74rem]">
          <div className="rounded-lg border border-line bg-ink-2/40 p-2">
            <p className="text-muted">Minimum</p>
            <p className="tabular font-semibold text-white">{formatMoney(plan.minAmountCents)}</p>
          </div>
          <div className="rounded-lg border border-line bg-ink-2/40 p-2">
            <p className="text-muted">Maximum</p>
            <p className="tabular font-semibold text-white">{formatMoney(plan.maxAmountCents)}</p>
          </div>
        </div>
        <div className="mt-auto">
          <PlanInvestForm
            planId={plan.id}
            min={plan.minAmountCents / 100}
            max={plan.maxAmountCents / 100}
            roiPct={plan.roiPct}
            durationDays={plan.durationDays}
            payoutCadence={plan.payoutCadence}
          />
        </div>
      </CardBody>
    </Card>
  );
}
