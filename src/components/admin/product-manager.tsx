"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/admin-ui";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatMoney } from "@/lib/utils";

export type ProductRecord = {
  id: string;
  kind: "bot" | "signal";
  name: string;
  category: string;
  description: string;
  successRatePct: number;
  dailyProfitPct: string;
  durationDays: number;
  minInvestmentCents: number;
  maxInvestmentCents: number;
  priceMonthlyCents: number;
  tier: string;
  features: string[];
  pairs: string;
  active: boolean;
};

type ProductForm = {
  name: string;
  category: string;
  description: string;
  successRatePct: string;
  dailyProfitPct: string;
  durationDays: string;
  minInvestment: string;
  maxInvestment: string;
  priceMonthly: string;
  tier: string;
  features: string;
  pairs: string;
  active: boolean;
};

const TIERS = ["Starter", "Pro", "Elite", "Quick", "Supreme", "Premium"] as const;

const fieldClass =
  "w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.8rem] text-fg placeholder:text-muted/70 focus:border-brand/60 focus:outline-none";
const labelClass = "block text-[0.72rem] font-medium text-soft";

function amount(cents: number) {
  return (cents / 100).toFixed(2);
}

function emptyForm(kind: "bot" | "signal"): ProductForm {
  return {
    name: "",
    category: kind === "signal" ? "mixed" : "crypto",
    description: "",
    successRatePct: "0",
    dailyProfitPct: "0",
    durationDays: "30",
    minInvestment: kind === "signal" ? "0" : "100",
    maxInvestment: kind === "signal" ? "0" : "10000",
    priceMonthly: "0",
    tier: kind === "signal" ? "Starter" : "Pro",
    features: "",
    pairs: kind === "signal" ? "Multi-asset" : "BTC, ETH",
    active: true,
  };
}

function fromProduct(product: ProductRecord): ProductForm {
  return {
    name: product.name,
    category: product.category,
    description: product.description,
    successRatePct: String(product.successRatePct),
    dailyProfitPct: product.dailyProfitPct,
    durationDays: String(product.durationDays),
    minInvestment: amount(product.minInvestmentCents),
    maxInvestment: amount(product.maxInvestmentCents),
    priceMonthly: amount(product.priceMonthlyCents),
    tier: product.tier,
    features: product.features.join(", "),
    pairs: product.pairs,
    active: product.active,
  };
}

export function ProductManager({
  products,
  kind,
  title,
  description,
}: {
  products: ProductRecord[];
  kind: "bot" | "signal";
  title: string;
  description: string;
}) {
  const action = useAdminAction();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(() => emptyForm(kind));

  function update<K extends keyof ProductForm>(key: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openNew() {
    setEditingId(null);
    setForm(emptyForm(kind));
    setShowForm(true);
  }

  function openEdit(product: ProductRecord) {
    setEditingId(product.id);
    setForm(fromProduct(product));
    setShowForm(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const minInvestment = Number(form.minInvestment);
    const maxInvestment = Number(form.maxInvestment);
    const priceMonthly = Number(form.priceMonthly);
    if (
      !Number.isFinite(minInvestment) ||
      !Number.isFinite(maxInvestment) ||
      !Number.isFinite(priceMonthly) ||
      maxInvestment < minInvestment
    ) {
      action.setNotice({
        tone: "error",
        title: "Check package details",
        message: "The maximum investment must be at least the minimum investment.",
      });
      return;
    }

    const payload = {
      id: editingId ?? undefined,
      kind,
      name: form.name.trim(),
      category: form.category.trim() || "mixed",
      description: form.description.trim(),
      successRatePct: Number(form.successRatePct),
      dailyProfitPct: form.dailyProfitPct.trim(),
      durationDays: Number(form.durationDays),
      minInvestment,
      maxInvestment,
      priceMonthly,
      tier: form.tier,
      features: form.features
        .split(",")
        .map((feature) => feature.trim())
        .filter(Boolean)
        .slice(0, 20),
      pairs: form.pairs.trim(),
      active: form.active,
    };

    void action.run(
      "/api/admin/trading/products",
      { method: "POST", body: JSON.stringify(payload) },
      {
        reason: `${editingId ? "Edit" : "Create"} ${kind} ${form.name.trim() || editingId}`,
        success: editingId ? "Catalogue entry updated." : "Catalogue entry created.",
        onSuccess: () => setShowForm(false),
      },
    );
  }

  const itemLabel = kind === "signal" ? "signal package" : "trading bot";

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow={kind === "signal" ? "Signal catalog" : "Bot catalog"}
        title={title}
        description={description}
        actions={
          <Button type="button" size="sm" onClick={openNew}>
            <Icon name="Plus" size={14} /> New {itemLabel}
          </Button>
        }
      />

      {showForm && (
        <AdminSection
          title={editingId ? `Edit ${itemLabel}` : `New ${itemLabel}`}
          subtitle={editingId ? `Updating ${editingId}` : `Add a ${itemLabel} to the client catalogue.`}
          icon={<Icon name="Settings" size={16} />}
        >
          <form onSubmit={submit} className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="product-name" className={labelClass}>Name</label>
                <input
                  id="product-name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-category" className={labelClass}>Category</label>
                <input
                  id="product-category"
                  required
                  maxLength={40}
                  value={form.category}
                  onChange={(event) => update("category", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-tier" className={labelClass}>Tier</label>
                <select
                  id="product-tier"
                  value={form.tier}
                  onChange={(event) => update("tier", event.target.value)}
                  className={fieldClass}
                >
                  {TIERS.map((tier) => (
                    <option key={tier} value={tier}>{tier}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="product-success" className={labelClass}>Success rate %</label>
                <input
                  id="product-success"
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="1"
                  value={form.successRatePct}
                  onChange={(event) => update("successRatePct", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-daily" className={labelClass}>Daily figure %</label>
                <input
                  id="product-daily"
                  required
                  maxLength={20}
                  value={form.dailyProfitPct}
                  onChange={(event) => update("dailyProfitPct", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-duration" className={labelClass}>Duration (days)</label>
                <input
                  id="product-duration"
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
                <label htmlFor="product-min" className={labelClass}>Minimum investment</label>
                <input
                  id="product-min"
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={form.minInvestment}
                  onChange={(event) => update("minInvestment", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-max" className={labelClass}>Maximum investment</label>
                <input
                  id="product-max"
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={form.maxInvestment}
                  onChange={(event) => update("maxInvestment", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-price" className={labelClass}>Monthly price</label>
                <input
                  id="product-price"
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={form.priceMonthly}
                  onChange={(event) => update("priceMonthly", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-pairs" className={labelClass}>Instruments</label>
                <input
                  id="product-pairs"
                  required
                  maxLength={240}
                  value={form.pairs}
                  onChange={(event) => update("pairs", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="product-features" className={labelClass}>Features (comma-separated)</label>
                <input
                  id="product-features"
                  maxLength={2000}
                  value={form.features}
                  onChange={(event) => update("features", event.target.value)}
                  className={fieldClass}
                />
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
              <label htmlFor="product-description" className={labelClass}>Description</label>
              <textarea
                id="product-description"
                rows={3}
                maxLength={2000}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                className={fieldClass}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" loading={action.busy}>
                {editingId ? "Save changes" : `Create ${itemLabel}`}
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
        title={title}
        subtitle={`${products.length} configured`}
        icon={<Icon name={kind === "signal" ? "Radar" : "Bot"} size={16} />}
        bodyClassName="px-0 pb-0"
      >
        {products.length === 0 ? (
          <AdminEmpty
            icon={kind === "signal" ? "Radar" : "Bot"}
            title={`No ${kind === "signal" ? "signals" : "bots"} configured`}
            description={`Create a ${itemLabel} to populate the client catalogue.`}
          />
        ) : (
          <div className="min-w-0 max-w-full overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                <tr>
                  <th className="px-5 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Figures</th>
                  <th className="px-3 py-2.5">Price</th>
                  <th className="px-3 py-2.5">Investment range</th>
                  <th className="px-3 py-2.5">Tier</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-5 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {products.map((product) => (
                  <tr key={product.id} className="text-soft transition-colors hover:bg-white/[0.02]">
                    <td className="px-5 py-3">
                      <p className="text-[0.8rem] font-semibold text-fg">{product.name}</p>
                      <p className="mt-0.5 line-clamp-1 text-[0.7rem] text-muted">{product.description}</p>
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] text-muted capitalize">{product.category}</td>
                    <td className="px-3 py-3 text-[0.74rem] tabular">
                      {product.successRatePct}% / {product.dailyProfitPct}%
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] tabular text-fg">
                      {formatMoney(product.priceMonthlyCents)}/mo
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] tabular">
                      {formatMoney(product.minInvestmentCents)} – {formatMoney(product.maxInvestmentCents)}
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] text-muted">{product.tier}</td>
                    <td className="px-3 py-3">
                      <Badge tone={product.active ? "teal" : "neutral"}>
                        {product.active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Button type="button" size="sm" variant="outline" onClick={() => openEdit(product)}>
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
