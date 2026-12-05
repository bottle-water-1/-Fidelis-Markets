import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { CreateStaffForm } from "@/components/admin/create-staff-form";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listStaff, staffStats } from "@/lib/staff";
import { can, ROLE_LABELS } from "@/lib/rbac";
import { formatDate, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff" };

export default async function AdminStaffPage() {
  const session = await requireStaff();
  const db = await getDb();
  const staff = await listStaff(db);
  const counts = await staffStats(db);
  const canManage = can(session.role, "staff.manage");

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Access control</Badge>
          <Badge tone="neutral">{counts.total} account{counts.total === 1 ? "" : "s"}</Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
          Staff accounts
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Manage administrator and staff logins. New accounts sign in at{" "}
          <span className="text-soft">/admin/login</span>.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Total staff" value={String(counts.total)} icon={<Icon name="Users" size={17} />} />
        <Stat label="Active" value={String(counts.active)} tone="up" icon={<Icon name="CheckCircle2" size={17} />} />
        <Stat label="2FA enabled" value={String(counts.twoFactorEnabled)} tone="gold" icon={<Icon name="ShieldCheck" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader title="Staff directory" subtitle="All administrator and staff accounts" />
          <CardBody className="px-0 pb-0">
            {staff.length === 0 ? (
              <p className="px-5 pb-6 text-[0.82rem] text-muted">No staff accounts found.</p>
            ) : (
              <div className="min-w-0 max-w-full overflow-x-auto">
                <table className="w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                      <th className="px-5 py-2.5 font-semibold">Name</th>
                      <th className="px-3 py-2.5 font-semibold">Role</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold">2FA</th>
                      <th className="px-3 py-2.5 font-semibold">Last sign-in</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {staff.map((s) => (
                      <tr key={s.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-5 py-3">
                          <p className="text-[0.8rem] font-semibold text-fg">{s.name}</p>
                          <p className="text-[0.68rem] text-muted">{s.email}</p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={s.role === "super_admin" ? "brand" : "neutral"}>
                            {ROLE_LABELS[s.role] ?? s.role}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={s.status === "active" ? "teal" : "neutral"} dot>
                            {s.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={s.totpEnabled ? "teal" : "gold"}>
                            {s.totpEnabled ? "On" : "Off"}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-[0.72rem] text-muted">
                          {s.lastLoginAt ? timeAgo(s.lastLoginAt) : "Never"}
                        </td>
                        <td className="px-5 py-3 text-right text-[0.72rem] text-muted">
                          {formatDate(s.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Create staff login"
            subtitle={canManage ? "Add a new administrator or staff account" : "Requires staff.manage permission"}
            icon={<Icon name="UserPlus" size={16} />}
          />
          <CardBody>
            {canManage ? (
              <CreateStaffForm />
            ) : (
              <div className="rounded-xl border border-gold/20 bg-gold/[0.05] px-3 py-3 text-[0.76rem] text-gold/90">
                Your role does not have permission to create staff accounts. Contact a super admin.
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
