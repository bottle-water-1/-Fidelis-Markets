"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/admin-ui";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatMoney } from "@/lib/utils";

export type CopyLeaderRecord = {
  id: string;
  name: string;
  bio: string;
  strategy: string;
  riskLevel: string;
  minAllocationCents: number;
  performancePct: string;
  winRatePct: number;
  followers: number;
  status: string;
};

type LeaderForm = {
  name: string;
  bio: string;
  strategy: string;
  riskLevel: string;
  minAllocation: string;
  performancePct: string;
  winRatePct: string;
  followers: string;
  status: string;
};

const RISK_LEVELS = ["low", "medium", "high"] as const;
const STATUSES = ["pending", "approved", "suspended"] as const;

const fieldClass =
  "w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.8rem] text-fg placeholder:text-muted/70 focus:border-brand/60 focus:outline-none";
const labelClass = "block text-[0.72rem] font-medium text-soft";

function amount(cents: number) {
  return (cents / 100).toFixed(2);
}

const EMPTY_FORM: LeaderForm = {
  name: "",
  bio: "",
  strategy: "",
  riskLevel: "medium",
  minAllocation: "100",
  performancePct: "0",
  winRatePct: "0",
  followers: "0",
  status: "approved",
};

function fromLeader(leader: CopyLeaderRecord): LeaderForm {
  return {
    name: leader.name,
    bio: leader.bio,
    strategy: leader.strategy,
    riskLevel: leader.riskLevel,
    minAllocation: amount(leader.minAllocationCents),
    performancePct: leader.performancePct,
    winRatePct: String(leader.winRatePct),
    followers: String(leader.followers),
    status: leader.status,
  };
}

function statusTone(status: string): "teal" | "gold" | "neutral" {
  if (status === "approved") return "teal";
  if (status === "pending") return "gold";
  return "neutral";
}

export function CopyTradingManager({ leaders }: { leaders: CopyLeaderRecord[] }) {
  const action = useAdminAction();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<LeaderForm>(EMPTY_FORM);

  function update<K extends keyof LeaderForm>(key: K, value: LeaderForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(leader: CopyLeaderRecord) {
    setEditingId(leader.id);
    setForm(fromLeader(leader));
    setShowForm(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const minAllocation = Number(form.minAllocation);
    if (!Number.isFinite(minAllocation)) {
      action.setNotice({
        tone: "error",
        title: "Check leader details",
        message: "Enter a valid minimum allocation.",
      });
      return;
    }

    const payload = {
      id: editingId ?? undefined,
      name: form.name.trim(),
      bio: form.bio.trim(),
      strategy: form.strategy.trim(),
      riskLevel: form.riskLevel,
      minAllocation,
      performancePct: form.performancePct.trim(),
      winRatePct: Number(form.winRatePct),
      followers: Number(form.followers),
      status: form.status,
    };

    void action.run(
      "/api/admin/trading/leaders",
      { method: "POST", body: JSON.stringify(payload) },
      {
        reason: `${editingId ? "Edit" : "Create"} copy leader ${form.name.trim() || editingId}`,
        success: editingId ? "Copy leader updated." : "Copy leader created.",
        onSuccess: () => setShowForm(false),
      },
    );
  }

  function decide(leader: CopyLeaderRecord, decision: "approved" | "suspended") {
    void action.run(
      "/api/admin/trading/leaders",
      {
        method: "PATCH",
        body: JSON.stringify({ id: leader.id, decision, reason: "Admin copy trading status change" }),
      },
      {
        reason: `${decision} copy leader ${leader.name}`,
        success: decision === "approved" ? "Leader approved." : "Leader suspended.",
      },
    );
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Copy trading"
        title="Copy trading leaders"
        description="Manage leader profiles, availability, and catalogue details."
        actions={
          <Button type="button" size="sm" onClick={openNew}>
            <Icon name="Plus" size={14} /> New leader
          </Button>
        }
      />

      {showForm && (
        <AdminSection
          title={editingId ? "Edit copy leader" : "New copy leader"}
          subtitle={editingId ? `Updating ${editingId}` : "Add a leader to the client catalogue."}
          icon={<Icon name="Settings" size={16} />}
        >
          <form onSubmit={submit} className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="leader-name" className={labelClass}>Name</label>
                <input
                  id="leader-name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="leader-risk" className={labelClass}>Risk level</label>
                <select
                  id="leader-risk"
                  value={form.riskLevel}
                  onChange={(event) => update("riskLevel", event.target.value)}
                  className={fieldClass}
                >
                  {RISK_LEVELS.map((risk) => (
                    <option key={risk} value={risk}>{risk}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="leader-status" className={labelClass}>Status</label>
                <select
                  id="leader-status"
                  value={form.status}
                  onChange={(event) => update("status", event.target.value)}
                  className={fieldClass}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="leader-min" className={labelClass}>Minimum allocation</label>
                <input
                  id="leader-min"
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={form.minAllocation}
                  onChange={(event) => update("minAllocation", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="leader-performance" className={labelClass}>Performance %</label>
                <input
                  id="leader-performance"
                  required
                  maxLength={20}
                  value={form.performancePct}
                  onChange={(event) => update("performancePct", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="leader-win" className={labelClass}>Win rate %</label>
                <input
                  id="leader-win"
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="1"
                  value={form.winRatePct}
                  onChange={(event) => update("winRatePct", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="leader-followers" className={labelClass}>Followers</label>
                <input
                  id="leader-followers"
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={form.followers}
                  onChange={(event) => update("followers", event.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="leader-strategy" className={labelClass}>Strategy</label>
                <textarea
                  id="leader-strategy"
                  rows={3}
                  maxLength={2000}
                  value={form.strategy}
                  onChange={(event) => update("strategy", event.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="leader-bio" className={labelClass}>Profile</label>
                <textarea
                  id="leader-bio"
                  rows={3}
                  maxLength={2000}
                  value={form.bio}
                  onChange={(event) => update("bio", event.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" loading={action.busy}>
                {editingId ? "Save changes" : "Create leader"}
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
        title="Leader catalogue"
        subtitle={`${leaders.length} configured`}
        icon={<Icon name="Users" size={16} />}
        bodyClassName="px-0 pb-0"
      >
        {leaders.length === 0 ? (
          <AdminEmpty
            icon="Users"
            title="No copy leaders configured"
            description="Create a leader to populate the client catalogue."
          />
        ) : (
          <div className="min-w-0 max-w-full overflow-x-auto">
            <table className="w-full min-w-[920px] text-left">
              <thead className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                <tr>
                  <th className="px-5 py-2.5">Leader</th>
                  <th className="px-3 py-2.5">Risk</th>
                  <th className="px-3 py-2.5">Min allocation</th>
                  <th className="px-3 py-2.5">Profile figures</th>
                  <th className="px-3 py-2.5">Followers</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-5 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {leaders.map((leader) => (
                  <tr key={leader.id} className="text-soft transition-colors hover:bg-white/[0.02]">
                    <td className="px-5 py-3">
                      <p className="text-[0.8rem] font-semibold text-fg">{leader.name}</p>
                      <p className="mt-0.5 line-clamp-1 text-[0.7rem] text-muted">{leader.strategy}</p>
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] text-muted capitalize">{leader.riskLevel}</td>
                    <td className="px-3 py-3 text-[0.74rem] tabular">{formatMoney(leader.minAllocationCents)}</td>
                    <td className="px-3 py-3 text-[0.74rem] tabular">
                      {leader.performancePct}% / {leader.winRatePct}%
                    </td>
                    <td className="px-3 py-3 text-[0.74rem] tabular">{leader.followers}</td>
                    <td className="px-3 py-3">
                      <Badge tone={statusTone(leader.status)}>{leader.status}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button type="button" size="sm" variant="outline" onClick={() => openEdit(leader)}>
                          <Icon name="Settings" size={13} /> Edit
                        </Button>
                        {leader.status !== "approved" && (
                          <Button type="button" size="sm" variant="ghost" onClick={() => decide(leader, "approved")}>
                            Approve
                          </Button>
                        )}
                        {leader.status !== "suspended" && (
                          <Button type="button" size="sm" variant="ghost" onClick={() => decide(leader, "suspended")}>
                            Suspend
                          </Button>
                        )}
                      </div>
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
