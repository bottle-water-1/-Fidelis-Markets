import type { Metadata } from "next";
import { and, desc, eq, sql } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { TwoFactorPanel } from "@/components/admin/two-factor-panel";
import { auditEvents as auditEventsTable, sessions as sessionsTable } from "@/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { findStaffById, staffStats } from "@/lib/staff";
import { ROLE_LABELS, ROLE_PERMISSIONS, permissionsFor } from "@/lib/rbac";
import { formatDateTime, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Security" };

export default async function AdminSecurityPage() {
  const session = await requireStaff();
  const db = await getDb();
  const staff = await findStaffById(db, session.id);
  const counts = await staffStats(db);

  const sessions = await db
    .select({
      id: sessionsTable.id,
      ip: sessionsTable.ip,
      userAgent: sessionsTable.userAgent,
      createdAt: sessionsTable.createdAt,
      expiresAt: sessionsTable.expiresAt,
      revokedAt: sessionsTable.revokedAt,
    })
    .from(sessionsTable)
    .where(and(eq(sessionsTable.userId, session.id), eq(sessionsTable.audience, "admin")))
    .orderBy(desc(sessionsTable.createdAt))
    .limit(6);

  const events = await db
    .select({
      id: auditEventsTable.id,
      action: auditEventsTable.action,
      createdAt: auditEventsTable.createdAt,
      ip: auditEventsTable.ip,
    })
    .from(auditEventsTable)
    .where(sql`${auditEventsTable.action} like 'staff.%'`)
    .orderBy(desc(auditEventsTable.createdAt))
    .limit(8);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Access control</Badge>
          <Badge tone={session.totpEnabled ? "teal" : "gold"} dot>
            {session.totpEnabled ? "2FA enabled" : "2FA recommended"}
          </Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
          Security & access
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Manage your second factor, review active staff sessions and inspect your permissions.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Your role" value={ROLE_LABELS[session.role]} sub="Least-privilege profile" icon={<Icon name="UserCog" size={17} />} />
        <Stat label="Permissions" value={String(permissionsFor(session.role).length)} sub="Capabilities granted" icon={<Icon name="Shield" size={17} />} tone="gold" />
        <Stat label="Staff using 2FA" value={`${counts.twoFactorEnabled}/${counts.total}`} sub="Across the team" icon={<Icon name="ShieldCheck" size={17} />} tone="up" />
        <Stat label="Admin sessions" value={String(sessions.filter((s) => !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now()).length)} sub="Yours, active" icon={<Icon name="Globe" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader
            title="Two-factor authentication"
            subtitle="TOTP — authenticator app"
            icon={<Icon name="Smartphone" size={16} />}
            action={<Badge tone={session.totpEnabled ? "teal" : "gold"}>{session.totpEnabled ? "On" : "Off"}</Badge>}
          />
          <CardBody>
            <TwoFactorPanel enabled={session.totpEnabled} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your permissions" subtitle={`${ROLE_LABELS[session.role]} role`} />
          <CardBody>
            <div className="flex flex-wrap gap-1.5">
              {permissionsFor(session.role).map((p) => (
                <span
                  key={p}
                  className="rounded-md border border-line bg-ink-2/70 px-2 py-1 text-[0.66rem] font-medium text-soft"
                >
                  {p}
                </span>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-line bg-ink-2/50 p-3">
              <p className="text-[0.72rem] font-semibold text-white">Role coverage</p>
              <div className="mt-2 space-y-1.5">
                {Object.entries(ROLE_PERMISSIONS).map(([role, perms]) => (
                  <div key={role} className="flex items-center justify-between text-[0.7rem]">
                    <span className={role === session.role ? "font-semibold text-brand-soft" : "text-muted"}>
                      {ROLE_LABELS[role as keyof typeof ROLE_LABELS]}
                    </span>
                    <span className="tabular text-muted">{perms.length} perms</span>
                  </div>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Your admin sessions" subtitle="12-hour lifetime · hashed tokens" />
          <CardBody className="px-0 pb-0">
            {sessions.length === 0 ? (
              <p className="px-5 pb-6 text-[0.82rem] text-muted">No sessions recorded.</p>
            ) : (
              <div className="divide-y divide-line/70">
                {sessions.map((s) => {
                  const active = !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now();
                  return (
                    <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-ink-2/70 text-muted">
                        <Icon name="Globe" size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.76rem] font-medium text-soft">
                          {s.ip ?? "unknown IP"}
                        </p>
                        <p className="truncate text-[0.64rem] text-muted">
                          {s.userAgent?.slice(0, 64) ?? "unknown device"}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge tone={active ? "teal" : "neutral"} dot={active}>
                          {active ? "Active" : "Ended"}
                        </Badge>
                        <p className="mt-1 text-[0.62rem] text-muted">
                          {formatDateTime(s.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent security events" subtitle="Staff authentication trail" />
          <CardBody className="px-0 pb-0">
            {events.length === 0 ? (
              <p className="px-5 pb-6 text-[0.82rem] text-muted">No staff events yet.</p>
            ) : (
              <div className="divide-y divide-line/70">
                {events.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span
                      className={
                        e.action.includes("failed")
                          ? "grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-rose/10 text-rose"
                          : "grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-teal/10 text-teal"
                      }
                    >
                      <Icon name={e.action.includes("failed") ? "AlertCircle" : "ShieldCheck"} size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.74rem] font-medium text-soft">{e.action}</p>
                      <p className="text-[0.62rem] text-muted">{e.ip ?? "—"}</p>
                    </div>
                    <span className="text-[0.62rem] text-muted">{timeAgo(e.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Staff account" subtitle="Identity and role assignment" />
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Name", value: staff?.name ?? session.name },
            { label: "Email", value: staff?.email ?? session.email },
            { label: "Role", value: ROLE_LABELS[session.role] },
            { label: "Last sign-in", value: staff?.lastLoginAt ? timeAgo(staff.lastLoginAt) : "—" },
          ].map((row) => (
            <div key={row.label} className="rounded-xl border border-line bg-ink-2/50 px-3.5 py-3">
              <p className="text-[0.62rem] uppercase tracking-[0.12em] text-muted">{row.label}</p>
              <p className="mt-1 truncate text-[0.8rem] font-semibold text-white">{row.value}</p>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
