"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { AdminErrorState, AdminSkeleton } from "@/components/admin/admin-ui";
import { auditActionLabel } from "@/lib/audit-labels";
import { formatCompactMoney, formatDate, timeAgo, titleCase } from "@/lib/utils";

type Kpis = {
  users: number;
  newUsers7d: number;
  kycBacklog: number;
  pendingDeposits: number;
  pendingWithdrawals: number;
  tradeVolumeCents: number;
  netPnlCents: number;
  activePlans: number;
  pendingLoans: number;
  openTickets: number;
  ledgerImbalanceCents: number;
};

type AuditItem = {
  id: string;
  action: string;
  actorEmail: string | null;
  actorType: string;
  ip: string | null;
  createdAt: string;
};

type SystemStat = {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "up" | "gold" | "down";
};

type DashboardData = {
  kpis: Kpis;
  alerts: string[];
  recentAudit: AuditItem[];
  systemStats: SystemStat[];
};

const QUICK_LINKS = [
  { href: "/admin/kyc", label: "KYC queue", icon: "Fingerprint" },
  { href: "/admin/deposits", label: "Deposits", icon: "ArrowDownToLine" },
  { href: "/admin/withdrawals", label: "Withdrawals", icon: "ArrowUpFromLine" },
  { href: "/admin/ledger", label: "Ledger", icon: "Receipt" },
  { href: "/admin/approvals", label: "Approvals", icon: "ShieldCheck" },
  { href: "/admin/audit", label: "Audit log", icon: "ScrollText" },
];

export function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/admin/dashboard", { cache: "no-store" });
        const json = await response.json();
        if (!response.ok || json.ok === false) {
          throw new Error(json.error ?? "Could not load dashboard metrics.");
        }
        if (active) setData(json as DashboardData);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not load dashboard metrics.");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (error) return <AdminErrorState message={error} />;
  if (!data) return <AdminSkeleton rows={6} />;

  const { kpis, alerts, recentAudit, systemStats } = data;
  const balanced = kpis.ledgerImbalanceCents === 0;

  return (
    <div className="space-y-5">
      {alerts.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-gold/30 bg-gold/[0.07] p-4"
        >
          <p className="flex items-center gap-2 text-[0.8rem] font-bold text-gold">
            <Icon name="Bell" size={15} /> {alerts.length} item{alerts.length === 1 ? "" : "s"}{" "}
            need attention
          </p>
          <ul className="mt-2 grid gap-1.5 text-[0.76rem] text-soft sm:grid-cols-2">
            {alerts.map((alert) => (
              <li key={alert} className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-gold" />
                {alert}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          label="New users (7d)"
          value={kpis.newUsers7d.toLocaleString()}
          sub={`${kpis.users.toLocaleString()} total accounts`}
          icon={<Icon name="Users" size={17} />}
        />
        <Stat
          label="KYC backlog"
          value={kpis.kycBacklog.toLocaleString()}
          sub="Submitted / in review"
          tone={kpis.kycBacklog > 0 ? "gold" : "up"}
          icon={<Icon name="Fingerprint" size={17} />}
        />
        <Stat
          label="Payments pending"
          value={(kpis.pendingDeposits + kpis.pendingWithdrawals).toLocaleString()}
          sub={`${kpis.pendingDeposits} deposits · ${kpis.pendingWithdrawals} withdrawals`}
          tone="gold"
          icon={<Icon name="CircleDollarSign" size={17} />}
        />
        <Stat
          label="Trade volume"
          value={formatCompactMoney(kpis.tradeVolumeCents)}
          sub={`Net P&L ${formatCompactMoney(kpis.netPnlCents)}`}
          icon={<Icon name="CandlestickChart" size={17} />}
        />
        <Stat
          label="Ledger imbalance"
          value={balanced ? "Balanced" : formatCompactMoney(kpis.ledgerImbalanceCents)}
          sub={balanced ? "Double-entry invariant holds" : "Investigate immediately"}
          tone={balanced ? "up" : "down"}
          icon={<Icon name="Gauge" size={17} />}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Active plans" value={kpis.activePlans.toLocaleString()} icon={<Icon name="Layers" size={17} />} />
        <Stat label="Pending loans" value={kpis.pendingLoans.toLocaleString()} tone={kpis.pendingLoans ? "gold" : "default"} icon={<Icon name="Banknote" size={17} />} />
        <Stat label="Open tickets" value={kpis.openTickets.toLocaleString()} tone={kpis.openTickets ? "gold" : "default"} icon={<Icon name="LifeBuoy" size={17} />} />
        <Stat label="Pending deposits" value={kpis.pendingDeposits.toLocaleString()} icon={<Icon name="ArrowDownToLine" size={17} />} />
        <Stat label="Pending withdrawals" value={kpis.pendingWithdrawals.toLocaleString()} icon={<Icon name="ArrowUpFromLine" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="System statistics"
              subtitle="Live platform totals and health"
              action={
                <Link
                  href="/admin/users"
                  className="inline-flex items-center gap-1 text-[0.76rem] font-semibold text-brand-soft hover:underline"
                >
                  Manage users <Icon name="ArrowRight" size={13} />
                </Link>
              }
            />
            <CardBody>
              {(() => {
                const stats = systemStats || [];
                const numeric = stats.map((s) => {
                  const n = Number(String(s.value).replace(/[^0-9.-]/g, ""));
                  return Number.isFinite(n) ? n : 0;
                });
                const max = Math.max(1, ...numeric);
                const barClass = (tone?: string) =>
                  tone === "up" ? "bg-teal" : tone === "gold" ? "bg-gold" : tone === "down" ? "bg-rose" : "bg-brand";
                return (
                  <div className="space-y-3">
                    {stats.map((stat, i) => {
                      const pct = Math.max(4, Math.round((numeric[i] / max) * 100));
                      return (
                        <div key={stat.label}>
                          <div className="mb-1 flex items-end justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[0.72rem] font-medium text-soft">{stat.label}</p>
                              {stat.sub ? <p className="text-[0.62rem] text-muted">{stat.sub}</p> : null}
                            </div>
                            <p className={"shrink-0 text-[0.82rem] font-bold tabular " + (stat.tone === "up" ? "text-teal" : stat.tone === "gold" ? "text-gold" : stat.tone === "down" ? "text-rose" : "text-fg")}>
                              {stat.value}
                            </p>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-2/80 ring-1 ring-line/60">
                            <div className={"h-full rounded-full " + barClass(stat.tone)} style={{ width: pct + "%" }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Audit stream"
              subtitle="Most recent privileged and account events"
              action={<Badge tone="teal" dot>Live</Badge>}
            />
            <CardBody className="px-0 pb-0">
              {recentAudit.length === 0 ? (
                <p className="px-5 pb-6 text-[0.82rem] text-muted">No events recorded yet.</p>
              ) : (
                <div className="divide-y divide-line/70">
                  {recentAudit.map((event) => (
                    <div key={event.id} className="flex items-start gap-3 px-5 py-2.5">
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-ink-2/70 text-muted">
                        <Icon
                          name={event.actorType === "staff" ? "Shield" : event.action.includes("login") ? "Lock" : "Users"}
                          size={13}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-[0.78rem] font-medium text-soft">
                          {auditActionLabel(event.action)}
                        </p>
                        <p className="break-all text-[0.66rem] text-muted">
                          {event.actorEmail ?? "system"}
                          {event.ip ? ` · ${event.ip}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-[0.64rem] text-muted/70">
                        {timeAgo(event.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Quick actions" subtitle="Jump to a review queue" icon={<Icon name="Zap" size={16} />} />
            <CardBody className="grid grid-cols-2 gap-2">
              {QUICK_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-2 rounded-xl border border-line bg-ink-2/40 px-3 py-2.5 text-[0.74rem] font-medium text-soft transition hover:border-brand/40 hover:text-fg"
                >
                  <Icon name={link.icon} size={15} className="text-brand-soft" />
                  {link.label}
                </Link>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Ledger integrity" subtitle="Double-entry invariants" icon={<Icon name="Gauge" size={16} />} />
            <CardBody className="space-y-3">
              {[
                { label: "Debits equal credits", ok: balanced, value: balanced ? "Pass" : "Fail" },
                { label: "Platform nets to zero", ok: balanced, value: balanced ? "Pass" : "Fail" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[0.78rem] text-muted">
                    <span
                      className={
                        row.ok
                          ? "grid h-4 w-4 place-items-center rounded-full bg-teal/15 text-teal"
                          : "grid h-4 w-4 place-items-center rounded-full bg-rose/15 text-rose"
                      }
                    >
                      <Icon name={row.ok ? "Check" : "AlertCircle"} size={10} />
                    </span>
                    {row.label}
                  </span>
                  <span className="tabular text-[0.76rem] font-semibold text-fg">{row.value}</span>
                </div>
              ))}
              <div className="border-t border-line/70 pt-3 text-[0.68rem] leading-relaxed text-muted">
                Every balance change is a balanced posting. The sum of all account balances is zero by
                construction.
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
