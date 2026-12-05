import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb, queryRows } from "@/lib/db";
import { sql } from "drizzle-orm";
import { auditActionLabel, auditTargetLabel, listAuditEvents } from "@/lib/audit";
import { formatDateTime, timeAgo, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log" };

const ACTIONS = [
  "all",
  "user.registered",
  "user.login",
  "user.login_failed",
  "user.logout",
  "staff.login",
  "staff.login_failed",
  "staff.logout",
  "staff.2fa_enabled",
  "staff.2fa_disabled",
  "settings.platform_status_changed",
];

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  await requireStaffPermission("audit.read");
  const sp = await searchParams;
  const db = await getDb();
  const action = sp.action && sp.action !== "all" ? sp.action : undefined;
  const events = await listAuditEvents(db, { limit: 100, action });

  const countResult = await queryRows<{
    all_events: number;
    staff_events: number;
    failed_events: number;
    security_events: number;
  }>(db, sql`
    select
      count(*)::int as all_events,
      count(*) filter (where actor_type = 'staff')::int as staff_events,
      count(*) filter (where action like '%failed%')::int as failed_events,
      count(*) filter (where action like 'staff.2fa%')::int as security_events
    from audit_events
  `);
  const counts = countResult[0];

  const totals = {
    all: Number(counts?.all_events ?? 0),
    staff: Number(counts?.staff_events ?? 0),
    failed: Number(counts?.failed_events ?? 0),
    security: Number(counts?.security_events ?? 0),
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Immutable trail</Badge>
          <Badge tone="neutral">Latest 100</Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
          Audit log
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Actor, target, IP address and timestamps for sensitive account and staff actions.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total events" value={Number(totals.all).toLocaleString()} icon={<Icon name="ScrollText" size={17} />} />
        <Stat label="Staff actions" value={Number(totals.staff).toLocaleString()} tone="gold" icon={<Icon name="Shield" size={17} />} />
        <Stat label="Failed attempts" value={Number(totals.failed).toLocaleString()} tone="down" icon={<Icon name="AlertCircle" size={17} />} />
        <Stat label="2FA events" value={Number(totals.security).toLocaleString()} tone="up" icon={<Icon name="ShieldCheck" size={17} />} />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 p-3">
          {ACTIONS.map((a) => {
            const active = (sp.action ?? "all") === a;
            return (
              <Link
                key={a}
                href={a === "all" ? "/admin/audit" : `/admin/audit?action=${encodeURIComponent(a)}`}
                className={
                  active
                    ? "rounded-lg bg-brand/15 px-2.5 py-1.5 text-[0.68rem] font-semibold text-brand-soft ring-1 ring-brand/25"
                    : "rounded-lg px-2.5 py-1.5 text-[0.68rem] font-medium text-muted hover:bg-white/5 hover:text-soft"
                }
              >
                {a === "all" ? "All events" : auditActionLabel(a)}
              </Link>
            );
          })}
        </div>

        <CardBody className="px-0 pb-0">
          {events.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-line bg-ink-2/70 text-muted">
                <Icon name="ScrollText" size={20} />
              </div>
              <p className="mt-3 text-[0.9rem] font-semibold text-fg">No events for this filter</p>
              <p className="mt-1 text-[0.78rem] text-muted">Try selecting a different event type.</p>
            </div>
          ) : (
            <div className="min-w-0 max-w-full overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                    <th className="px-5 py-2.5 font-semibold">When</th>
                    <th className="px-3 py-2.5 font-semibold">Action</th>
                    <th className="px-3 py-2.5 font-semibold">Actor</th>
                    <th className="px-3 py-2.5 font-semibold">Role</th>
                    <th className="px-3 py-2.5 font-semibold">Target</th>
                    <th className="px-5 py-2.5 text-right font-semibold">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {events.map((e) => {
                    const failed = e.action.includes("failed");
                    return (
                      <tr key={e.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-5 py-2.5">
                          <p className="text-[0.74rem] font-medium text-soft">
                            {formatDateTime(e.createdAt)}
                          </p>
                          <p className="text-[0.62rem] text-muted">{timeAgo(e.createdAt)}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={failed ? "rose" : e.actorType === "staff" ? "gold" : "brand"}>
                            {auditActionLabel(e.action)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-[0.74rem] text-soft">{e.actorEmail ?? "system"}</p>
                          <p className="text-[0.62rem] text-muted">{e.actorType}</p>
                        </td>
                        <td className="px-3 py-2.5 text-[0.72rem] text-muted">
                          {e.actorRole ? titleCase(e.actorRole) : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-[0.72rem] text-muted">
                          {e.targetType
                            ? `${auditTargetLabel(e.targetType)} · ${e.targetId?.slice(0, 8) ?? "—"}`
                            : "—"}
                        </td>
                        <td className="px-5 py-2.5 text-right text-[0.7rem] text-muted">
                          {e.ip ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
