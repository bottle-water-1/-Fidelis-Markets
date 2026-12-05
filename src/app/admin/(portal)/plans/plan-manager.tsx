"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/admin-ui";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { Plan } from "@/lib/plans";
import { formatMoney } from "@/lib/utils";

type Category = "crypto" | "stock" | "real_estate" | "other";
type Cadence = "end" | "daily" | "weekly" | "monthly";

type PlanForm = {
  name: string;
  category: Category;
  minAmount: string;
  maxAmount: string;
  durationDays: string;
  roiPct: string;
  payoutCadence: Cadence;
  bonus: string;
  description: string;
  active: boolean;
};

const EMPTY_FORM: PlanForm = {
  name: "",
  category: "crypto",
  minAmount: "100",
  maxAmount: "10000",
  durationDays: "30",
  roiPct: "5",
  payoutCadence: "end",
  bonus: "0",
  description: "",
  active: true,
};

const fieldClass =
  "w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.8rem] text-fg placeholder:text-muted/70 focus:border-brand/60 focus:outline-none";
const labelClass = "block text-[0.72rem] font-medium text-soft";

function amount(cents: number) {
  return (cents / 100).toFixed(2);
}

function fromPlan(plan: Plan): PlanForm {
  return {
    name: plan.name,
    category: plan.category as Category,
    minAmount: amount(plan.minAmountCents),
    maxAmount: amount(plan.maxAmountCents),
    durationDays: String(plan.durationDays),
    roiPct: plan.roiPct,
    payoutCadence: plan.payoutCadence as Cadence,
    bonus: amount(plan.bonusCents),
    description: plan.description ?? "",
    active: plan.active,
  };
}

export function PlanManager({ plans }: { plans: Plan[] }) {
  const action = useAdminAction();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PlanForm>(EMPTY_FORM);

  function update<K extends keyof PlanForm>(key: K, value: PlanForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(plan: Plan) {
    setEditingId(plan.id);
    setForm(fromPlan(plan));
    setShowForm(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const minAmount = Number(form.minAmount);
    const maxAmount = Number(form.maxAmount);
    const bonus = Number(form.bonus || 0);
    if (!Number.isFinite(minAmount) || !Number.isFinite(maxAmount) || maxAmount < minAmount) {
      action.setNotice({
        tone: "error",
        title: "Check plan details",
        message: "The maximum amount must be at least the minimum amount.",
      });
      return;
    }

    const payload = {
      name: form.name.trim(),
      category: form.category,
      minAmount,
      maxAmount,
      durationDays: Number(form.durationDays),
      roiPct: form.roiPct.trim(),
      payoutCadence: form.payoutCadence,
      bonus,
      description: form.description.trim(),
      active: form.active,
    };

    void action.run(
      editingId ? `/api/admin/plans/${editingId}` : "/api/admin/plans",
      {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      },
      {
        reason: `${editingId ? "Edit" : "Create"} plan ${form.name.trim() || editingId}`,
        success: editingId ? "Plan updated." : "Plan created.",
        onSuccess: () => setShowForm(false),
      },
    );
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Investment plans"
        title="Plan catalog"
        description="Manage investment plan offerings and visibility."
        actions={
          <Button type="button" size="sm" onClick={openNew}>
            <Icon name="Plus" size={14} /> New plan
          </Button>
        }
      />

      {showForm && (
        <AdminSection
          title={editingId ? "Edit plan" : "New plan"}
          subtitle={editingId ? `Updating ${editingId}` : "Add a plan to the client catalogue."}
          icon={<Icon name="Settings" size={16} />}
        >
          <form onSubmit={submit} className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="plan-name" className={labelClass}>Name</label>
                <input
                  id="plan-name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="plan-category" className={labelClass}>Category</label>
                <select
                  id="plan-category"
                  value={form.category}
                  onChange={(event) => update("category", event.target.value as Category)}
                  className={fieldClass}
                >
                  <option value="crypto">Crypto</option>
                  <option value="stock">Stock</option>
                  <option value="real_estate">Real estate</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="plan-roi" className={labelClass}>ROI %</label>
                <input
                  id="plan-roi"
                  required
                  maxLength={20}
                  value={form.roiPct}
                  onChange={(event) => update("roiPct", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="plan-min" className={labelClass}>Minimum amount</label>
                <input
                  id="plan-min"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={form.minAmount}
                  onChange={(event) => update("minAmount", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="plan-max" className={labelClass}>Maximum amount</label>
                <input
                  id="plan-max"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={form.maxAmount}
                  onChange={(event) => update("maxAmount", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="plan-bonus" className={labelClass}>Bonus</label>
                <input
                  id="plan-bonus"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.bonus}
                  onChange={(event) => update("bonus", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="plan-duration" className={labelClass}>Duration (days)</label>
                <input
                  id="plan-duration"
                  type="number"
                  required
                  min="1"
                  max="3650"
                  value={form.durationDays}
                  onChange={(event) => update("durationDays", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="plan-cadence" className={labelClass}>Payout cadence</label>
                <select
                  id="plan-cadence"
                  value={form.payoutCadence}
                  onChange={(event) => update("payoutCadence", event.target.value as Cadence)}
                  className={fieldClass}
                >
                  <option value="end">End of term</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <label className="flex items-end gap-2 pb-2 text-[0.78rem] text-soft">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(event) => update("active", event.target.checked)}
                  className="h-4 w-4 rounded border-line bg-ink-2"
                />
                Visible to clients
              </label>
            </div>
            <div>
              <label htmlFor="plan-description" className={labelClass}>Description</label>
              <textarea
                id="plan-description"
                rows={3}
                maxLength={2000}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                className={fieldClass}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" loading={action.busy}>
                {editingId ? "Save changes" : "Create plan"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
            <ActionFeedback action={action} />
          </form>
        </AdminSection>
      )}

      <AdminSection
        title="Plans"
        subtitle={`${plans.length} configured`}
        icon={<Icon name="Layers" size={16} />}
        bodyClassName="px-0 pb-0"
      >
        {plans.length === 0 ? (
          <AdminEmpty
            icon="Layers"
            title="No plans configured"
            description="Create a plan to populate the client catalogue."
          />
        ) : (
          <div className="min-w-0 max-w-full overflow-x-auto">
            <table className="w-full min-w-[940px] text-left">
              <thead className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                <tr>
                  <th className="px-5 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Range</th>
                  <th className="px-3 py-2.5">Duration</th>
                  <th className="px-3 py-2.5">ROI</th>
                  <th className="px-3 py-2.5">Payout</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-5 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {plans.map((plan) => (
                  <tr key={plan.id} className="text-soft transition-colors hover:bg-white/[0.02]">
                    <td className="px-5 py-3 text-[0.8rem] font-semibold text-fg">{plan.name}</td>
                    <td className="px-3 py-3 text-[0.74rem] text-muted capitalize">
                      {plan.category.replace("_", " ")}
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] tabular">
                      {formatMoney(plan.minAmountCents)} – {formatMoney(plan.maxAmountCents)}
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] text-muted">{plan.durationDays} days</td>
                    <td className="px-3 py-3 text-[0.74rem] font-semibold text-teal">{plan.roiPct}%</td>
                    <td className="px-3 py-3 text-[0.74rem] text-muted capitalize">{plan.payoutCadence}</td>
                    <td className="px-3 py-3">
                      <Badge tone={plan.active ? "teal" : "neutral"}>
                        {plan.active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Button type="button" size="sm" variant="outline" onClick={() => openEdit(plan)}>
                        <Icon name="Settings" size={13} /> Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>

      {!showForm && <ActionFeedback action={action} />}
    </div>
  );
}
