import type { Metadata } from "next";
import Link from "next/link";
import { requireStaffPermission } from "@/lib/auth/session";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ROLE_LABELS } from "@/lib/rbac";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const staff = await requireStaffPermission("reports.read");
  const roleLabel = ROLE_LABELS[staff.role] ?? staff.role;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="rose" dot>Staff console</Badge>
            <Badge tone="brand">{roleLabel}</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
            Operations overview
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            Platform health, review queues and ledger integrity at a glance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/deposits"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 text-[0.8rem] font-semibold text-fg hover:border-line-2"
          >
            <Icon name="ArrowDownToLine" size={15} /> Deposits
          </Link>
          <Link
            href="/admin/withdrawals"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 text-[0.8rem] font-semibold text-fg hover:border-line-2"
          >
            <Icon name="ArrowUpFromLine" size={15} /> Withdrawals
          </Link>
          <Link
            href="/admin/users"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-[0.8rem] font-semibold text-white hover:brightness-110"
          >
            <Icon name="Users" size={15} /> Manage users
          </Link>
        </div>
      </div>

      <AdminDashboard />
    </div>
  );
}
