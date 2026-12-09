import type { Metadata } from "next";
import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { UserRowActions } from "@/components/admin/user-row-actions";
import { AdminEmpty, AdminPageHeader, AdminPagination } from "@/components/admin/admin-ui";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { kycStatusForUser } from "@/lib/kyc";
import { can } from "@/lib/rbac";
import { userCashBalanceCents } from "@/lib/ledger";
import { listUsers, userStats } from "@/lib/users";
import { formatDate, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Users" };

const PAGE_SIZE = 15;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; q?: string; status?: string; page?: string }>;
}) {
  const staff = await requireStaffPermission("users.read");
  const sp = await searchParams;
  const db = await getDb();
  const search = (sp.search ?? sp.q ?? "").trim();
  const status = sp.status ?? "";
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const { users, total } = await listUsers(db, {
    search,
    status: status || undefined,
    limit: PAGE_SIZE,
    offset,
  });
  const stats = await userStats(db);
  const [balances, kycStates] = await Promise.all([
    Promise.all(users.map((u) => userCashBalanceCents(db, u.id))),
    Promise.all(users.map((u) => kycStatusForUser(db, u.id))),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const canWrite = can(staff.role, "users.write");

  function pageHref(next: number) {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    if (next > 1) params.set("page", String(next));
    const qs = params.toString();
    return qs ? `/admin/users?${qs}` : "/admin/users";
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Client accounts"
        title="User management"
        description="Search accounts, review identity and balance state, and manage account access."
        badges={<Badge tone="neutral">{total.toLocaleString()} results</Badge>}
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Total accounts" value={stats.total.toLocaleString()} icon={<Icon name="Users" size={17} />} />
        <Stat label="Active" value={stats.active.toLocaleString()} tone="up" icon={<Icon name="CheckCircle2" size={17} />} />
        <Stat label="New this week" value={stats.newThisWeek.toLocaleString()} tone="gold" icon={<Icon name="Sparkles" size={17} />} />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line/70 p-4 sm:flex-row sm:items-center">
          <form action="/admin/users" className="flex flex-1 flex-col gap-2 sm:flex-row">
            <label htmlFor="users-search" className="sr-only">
              Search users
            </label>
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-ink-2/80 px-3 focus-within:border-brand/60">
              <Icon name="Search" size={15} className="text-muted" />
              <input
                id="users-search"
                name="search"
                defaultValue={search}
                placeholder="Search by email, name, username or user ID"
                className="h-10 w-full bg-transparent text-[0.82rem] text-fg placeholder:text-muted/70 focus:outline-none"
              />
            </div>
            <label htmlFor="users-status" className="sr-only">
              Filter by status
            </label>
            <select
              id="users-status"
              name="status"
              defaultValue={status}
              className="h-10 rounded-xl border border-line bg-ink-2/80 px-3 text-[0.8rem] text-fg focus:outline-none"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="pending_verification">Pending verification</option>
              <option value="restricted">Restricted</option>
              <option value="suspended">Suspended</option>
              <option value="closed">Closed</option>
            </select>
            <Button type="submit" size="md" variant="secondary">
              Filter
            </Button>
          </form>
          {(search || status) && (
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1.5 text-[0.76rem] font-medium text-muted hover:text-soft"
            >
              <Icon name="X" size={13} /> Clear
            </Link>
          )}
        </div>

        <CardBody className="px-0 pb-0">
          {users.length === 0 ? (
            <AdminEmpty
              icon="Users"
              title="No matching accounts"
              description="Try a different search term or clear the status filter."
            />
          ) : (
            <div className="min-w-0 max-w-full overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                    <th scope="col" className="px-5 py-2.5 font-semibold">Account</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">KYC</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Country</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Balance</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Joined</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {users.map((u, i) => (
                    <tr key={u.id} className="group transition-colors hover:bg-white/[0.02]">
                      <td className="px-5 py-3">
                        <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[linear-gradient(140deg,rgba(92,149,255,0.35),rgba(34,211,167,0.35))] text-[0.64rem] font-bold text-white ring-1 ring-white/10">
                            {(u.displayName || u.email).slice(0, 2).toUpperCase()}
                          </span>
                          <span className="min-w-0">
                            <span className="block break-all text-[0.8rem] font-semibold text-fg group-hover:text-brand-soft">
                              {u.displayName || u.email}
                            </span>
                            <span className="block break-all text-[0.68rem] text-muted">{u.email}</span>
                            <span className="mt-0.5 block text-[0.64rem] text-muted/80 sm:hidden">Joined {formatDate(u.createdAt)}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3"><StatusBadge status={u.status} /></td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            kycStates[i] === "approved"
                              ? "teal"
                              : kycStates[i] === "rejected"
                                ? "rose"
                                : kycStates[i] === "not_started"
                                  ? "neutral"
                                  : "gold"
                          }
                        >
                          {titleCase(kycStates[i] ?? "not_started")}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-[0.76rem] text-soft">{u.country || "—"}</td>
                      <td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-fg">
                        ${((balances[i] ?? 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-3 text-[0.72rem] text-muted">{formatDate(u.createdAt)}</td>
                      <td className="px-5 py-3">
                        <UserRowActions
                          userId={u.id}
                          userEmail={u.email}
                          status={u.status}
                          canWrite={canWrite}
                          profile={{
                            firstName: u.firstName,
                            lastName: u.lastName,
                            displayName: u.displayName,
                            phone: u.phone,
                            country: u.country,
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>

        <AdminPagination page={page} pages={pages} total={total} href={pageHref} />
      </Card>

      <p className="text-[0.68rem] text-muted/70">
        Balances are derived from the double-entry ledger and reconcile across the platform.
      </p>
    </div>
  );
}
