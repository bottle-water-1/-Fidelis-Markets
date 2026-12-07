import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { DepositWalletForm } from "@/components/admin/deposit-wallet-form";
import { PlatformStatusForm } from "@/components/admin/platform-status-form";
import { requireStaff } from "@/lib/auth/session";
import { getDb, getSetting } from "@/lib/db";
import { getDepositWallets } from "@/lib/deposit-wallets";
import { can } from "@/lib/rbac";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const staff = await requireStaff();
  const db = await getDb();
  const status = (await getSetting(db, "platform_status")) ?? "operational";
  const depositWallets = await getDepositWallets(db);
  const canManage = can(staff.role, "settings.manage");

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Platform configuration</Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
          Settings
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Manage platform availability and the deposit wallet details shown to clients.
        </p>
      </div>

      <Card>
        <CardHeader
          title="Platform status"
          subtitle="Applies to client actions across the platform"
          icon={<Icon name="Gauge" size={16} />}
        />
        <CardBody className="space-y-3">
          <PlatformStatusForm current={status} canManage={canManage} />
          <p className="text-[0.72rem] leading-relaxed text-muted">
            When status is set to <span className="font-semibold text-soft">Maintenance</span>, client deposits, withdrawals, trades, transfers, and new subscriptions are paused until you switch back to Operational.
          </p>
        </CardBody>
      </Card>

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
    </div>
  );
}
