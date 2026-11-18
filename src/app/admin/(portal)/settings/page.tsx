import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { DepositWalletForm } from "@/components/admin/deposit-wallet-form";
import { PlatformStatusForm } from "@/components/admin/platform-status-form";
import { requireStaff } from "@/lib/auth/session";
import { getDb, databaseDriver, getSetting, isDemoMode, listSettings } from "@/lib/db";
import { getDepositWallets } from "@/lib/deposit-wallets";
import { can, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/rbac";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const staff = await requireStaff();
  const db = await getDb();
  const settings = await listSettings(db);
  const demo = await isDemoMode(db);
  const status = (await getSetting(db, "platform_status")) ?? "operational";
  const depositWallets = await getDepositWallets(db);
  const canManage = can(staff.role, "settings.manage");

  const env = [
    { label: "Environment", value: demo ? "Demo (simulated money)" : "Live" },
    { label: "Database", value: databaseDriver() === "postgres" ? "PostgreSQL · pg" : "PostgreSQL · PGlite" },
    { label: "Session TTL — client", value: "7 days" },
    { label: "Session TTL — staff", value: "12 hours" },
    { label: "Ledger model", value: "Double-entry" },
    { label: "Audit", value: "Enabled (append-only)" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Platform configuration</Badge>
          <Badge tone={demo ? "gold" : "rose"} dot>
            {demo ? "Demo mode" : "Live mode"}
          </Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
          Settings
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Platform status, runtime configuration and the role/permission matrix.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Platform status" value={status.replace(/_/g, " ")} tone={status === "operational" ? "up" : "gold"} icon={<Icon name="Gauge" size={17} />} />
        <Stat label="Environment" value={demo ? "Demo" : "Live"} sub="Simulated balances" icon={<Icon name="FlaskConical" size={17} />} tone="gold" />
        <Stat label="Staff roles" value={String(Object.keys(ROLE_PERMISSIONS).length)} sub="Least privilege" icon={<Icon name="Users" size={17} />} />
        <Stat label="Permissions" value={String(PERMISSIONS.length)} sub="Capability catalogue" icon={<Icon name="ShieldCheck" size={17} />} tone="up" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Platform status" subtitle="Shown to staff and in status surfaces" icon={<Icon name="Gauge" size={16} />} />
          <CardBody>
            <PlatformStatusForm current={status} canManage={canManage} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Store values" subtitle="Key/value configuration in Postgres" />
          <CardBody className="space-y-2">
            {settings.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                <div>
                  <p className="text-[0.76rem] font-medium text-white">{s.key}</p>
                  <p className="text-[0.62rem] text-muted">{formatDateTime(s.updated_at)}</p>
                </div>
                <code className="rounded-md border border-line bg-ink-2/80 px-2 py-1 text-[0.68rem] text-brand-soft">
                  {s.value}
                </code>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Deposit wallets"
          subtitle="Address, network and QR target shown per payment method"
          icon={<Icon name="Wallet" size={16} />}
        />
        <CardBody>
          <DepositWalletForm initialWallets={depositWallets} canManage={canManage} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Role / permission matrix" subtitle="Code-defined permissions enforced server-side" />
        <CardBody className="px-0 pb-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-line/70 text-[0.6rem] uppercase tracking-[0.1em] text-muted">
                  <th className="sticky left-0 bg-panel px-5 py-2.5 font-semibold">Permission</th>
                  {Object.keys(ROLE_PERMISSIONS).map((role) => (
                    <th key={role} className="px-2 py-2.5 text-center font-semibold">
                      {ROLE_LABELS[role as keyof typeof ROLE_LABELS]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {PERMISSIONS.map((perm) => (
                  <tr key={perm} className="hover:bg-white/[0.02]">
                    <td className="sticky left-0 bg-panel px-5 py-2 text-[0.7rem] font-medium text-soft">
                      {perm}
                    </td>
                    {Object.values(ROLE_PERMISSIONS).map((perms, i) => (
                      <td key={i} className="px-2 py-2 text-center">
                        {perms.includes(perm) ? (
                          <span className="inline-grid h-4 w-4 place-items-center rounded-full bg-teal/15 text-teal">
                            <Icon name="Check" size={10} />
                          </span>
                        ) : (
                          <span className="inline-block h-px w-2 bg-line-2" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Runtime" subtitle="Non-secret environment facts" />
          <CardBody className="space-y-2">
            {env.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                <span className="text-[0.74rem] text-muted">{row.label}</span>
                <span className="text-[0.76rem] font-medium text-white">{row.value}</span>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Change management" subtitle="What is editable today" />
          <CardBody className="space-y-2.5 text-[0.76rem] leading-relaxed text-muted">
            <p>
              Platform status is live and audited. Staff accounts, plans, fees and market
              configuration become editable in later phases through dedicated admin modules rather
              than free-form settings.
            </p>
            <div className="rounded-xl border border-gold/20 bg-gold/[0.05] px-3 py-2.5 text-[0.72rem] text-gold/90">
              Demo mode is controlled by the <code className="text-gold">DEMO_MODE</code>{" "}
              environment variable. Flipping it does not enable real custody or payments — those
              require production integrations and licensing.
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
