import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { UserActions } from "@/components/admin/user-actions";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { KycDocumentGallery } from "@/components/admin/kyc-document-gallery";
import { sessions as sessionsTable, users as usersTable, planSubscriptions, plans, botSubscriptions, botProducts, copySubscriptions, copyLeaders } from "@/db/schema";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCurrentKycApplication } from "@/lib/kyc";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";
import { can } from "@/lib/rbac";
import { findUserById } from "@/lib/users";
import { formatDate, formatDateTime, formatMoney, titleCase, transactionTypeLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "User detail" };

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requireStaffPermission("users.read");
  const { id } = await params;
  const db = await getDb();
  const user = await findUserById(db, id);
  if (!user) notFound();

  const [profileRow] = await db
    .select({ adminNotes: usersTable.adminNotes })
    .from(usersTable)
    .where(eq(usersTable.id, user.id))
    .limit(1);

  const [balance, transactions, kyc, sessions, activePlanSubs, botSubs, copySubs] = await Promise.all([
    userCashBalanceCents(db, user.id),
    listUserTransactions(db, user.id, 10),
    getCurrentKycApplication(db, user.id),
    db
      .select({
        id: sessionsTable.id,
        ip: sessionsTable.ip,
        userAgent: sessionsTable.userAgent,
        createdAt: sessionsTable.createdAt,
        expiresAt: sessionsTable.expiresAt,
        revokedAt: sessionsTable.revokedAt,
      })
      .from(sessionsTable)
      .where(and(eq(sessionsTable.userId, user.id), eq(sessionsTable.audience, "user")))
      .orderBy(desc(sessionsTable.createdAt))
      .limit(8),
    db
      .select({
        id: planSubscriptions.id,
        status: planSubscriptions.status,
        principalCents: planSubscriptions.principalCents,
        startedAt: planSubscriptions.startedAt,
        maturesAt: planSubscriptions.maturesAt,
        planName: plans.name,
        category: plans.category,
      })
      .from(planSubscriptions)
      .innerJoin(plans, eq(plans.id, planSubscriptions.planId))
      .where(eq(planSubscriptions.userId, user.id))
      .orderBy(desc(planSubscriptions.startedAt))
      .limit(20),
    db
      .select({
        id: botSubscriptions.id,
        kind: botProducts.kind,
        status: botSubscriptions.status,
        amountCents: botSubscriptions.amountCents,
        startedAt: botSubscriptions.startedAt,
        endsAt: botSubscriptions.endsAt,
        name: botProducts.name,
      })
      .from(botSubscriptions)
      .innerJoin(botProducts, eq(botProducts.id, botSubscriptions.productId))
      .where(eq(botSubscriptions.userId, user.id))
      .orderBy(desc(botSubscriptions.startedAt))
      .limit(20),
    db
      .select({
        id: copySubscriptions.id,
        status: copySubscriptions.status,
        allocationCents: copySubscriptions.allocationCents,
        startedAt: copySubscriptions.startedAt,
        leaderName: copyLeaders.name,
      })
      .from(copySubscriptions)
      .innerJoin(copyLeaders, eq(copyLeaders.id, copySubscriptions.leaderId))
      .where(eq(copySubscriptions.userId, user.id))
      .orderBy(desc(copySubscriptions.startedAt))
      .limit(20),
  ]);

  const activePlans = activePlanSubs.filter((s) => s.status === "active");
  const activeSignals = botSubs.filter((s) => s.kind === "signal" && s.status === "active");
  const activeBots = botSubs.filter((s) => s.kind === "bot" && s.status === "active");
  const activeCopy = copySubs.filter((s) => s.status === "active");

  const activeSessions = sessions.filter(
    (s) => !s.revokedAt && s.expiresAt.getTime() > Date.now(),
  ).length;

  const docs = kyc?.documents ?? [];
  const hasIdentityDoc = docs.some((doc) => /passport|national_id|drivers_license|identity/.test(doc.kind));
  const hasAddressDoc = docs.some((doc) => /address|utility|proof/.test(doc.kind));
  const checklist = [
    { label: "Identity application submitted", done: Boolean(kyc?.submittedAt) },
    { label: "Identity document uploaded", done: hasIdentityDoc },
    { label: "Proof of address uploaded", done: hasAddressDoc },
    { label: "KYC decision recorded", done: kyc?.status === "approved" || kyc?.status === "rejected" },
  ];
  const canWrite = can(staff.role, "users.write");

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[0.74rem] text-muted">
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 hover:text-soft">
          <Icon name="ArrowRight" size={13} className="rotate-180" /> Users
        </Link>
        <span className="text-line-2">/</span>
        <span className="min-w-0 break-all text-soft">{user.displayName || user.email}</span>
      </nav>

      <AdminPageHeader
        eyebrow="Client account"
        title={user.displayName || user.email}
        description={user.email}
        badges={
          <>
            <StatusBadge status={user.status} />
            <Badge tone="neutral">{titleCase(user.role)}</Badge>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Cash balance" value={formatMoney(balance)} sub="USD cash ledger" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Ledger postings" value={String(transactions.length)} sub="Most recent 10" icon={<Icon name="Receipt" size={17} />} />
        <Stat label="Active sessions" value={String(activeSessions)} sub="Client audience" icon={<Icon name="Globe" size={17} />} tone="gold" />
        <Stat label="Member since" value={formatDate(user.createdAt)} sub={user.country || "Country not set"} icon={<Icon name="Clock" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Active plans & investments" subtitle="Plans, signals, bots and copy trading for this user" />
            <CardBody className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-line bg-ink-2/40 p-3"><p className="text-[0.64rem] uppercase tracking-[0.12em] text-muted">Active plans</p><p className="mt-1 tabular text-[1.1rem] font-bold text-fg">{activePlans.length}</p></div>
                <div className="rounded-xl border border-line bg-ink-2/40 p-3"><p className="text-[0.64rem] uppercase tracking-[0.12em] text-muted">Active signals</p><p className="mt-1 tabular text-[1.1rem] font-bold text-fg">{activeSignals.length}</p></div>
                <div className="rounded-xl border border-line bg-ink-2/40 p-3"><p className="text-[0.64rem] uppercase tracking-[0.12em] text-muted">Trading bots</p><p className="mt-1 tabular text-[1.1rem] font-bold text-fg">{activeBots.length}</p></div>
                <div className="rounded-xl border border-line bg-ink-2/40 p-3"><p className="text-[0.64rem] uppercase tracking-[0.12em] text-muted">Copy trading</p><p className="mt-1 tabular text-[1.1rem] font-bold text-fg">{activeCopy.length}</p></div>
              </div>
              <div className="space-y-3">
                <div><p className="mb-2 text-[0.72rem] font-semibold text-soft">Plans / investments</p>{activePlanSubs.length===0?<p className="text-[0.76rem] text-muted">No plan subscriptions.</p>:<div className="space-y-2">{activePlanSubs.slice(0,8).map((s)=>(<div key={s.id} className="flex flex-col gap-2 rounded-xl border border-line/70 bg-ink-2/30 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-[0.8rem] font-semibold text-fg">{s.planName} <span className="font-normal text-muted">({s.category})</span></p><p className="text-[0.68rem] text-muted">{formatMoney(s.principalCents)} - started {formatDate(s.startedAt)} - matures {formatDate(s.maturesAt)}</p></div><StatusBadge status={s.status} /></div>))}</div>}</div>
                <div><p className="mb-2 text-[0.72rem] font-semibold text-soft">Signal subscriptions</p>{botSubs.filter((s)=>s.kind==='signal').length===0?<p className="text-[0.76rem] text-muted">No signal subscriptions.</p>:<div className="space-y-2">{botSubs.filter((s)=>s.kind==='signal').slice(0,8).map((s)=>(<div key={s.id} className="flex flex-col gap-2 rounded-xl border border-line/70 bg-ink-2/30 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-[0.8rem] font-semibold text-fg">{s.name}</p><p className="text-[0.68rem] text-muted">{formatMoney(s.amountCents)} - {formatDate(s.startedAt)}{s.endsAt ? " to "+formatDate(s.endsAt):""}</p></div><StatusBadge status={s.status} /></div>))}</div>}</div>
                <div><p className="mb-2 text-[0.72rem] font-semibold text-soft">Trading bot subscriptions</p>{botSubs.filter((s)=>s.kind==='bot').length===0?<p className="text-[0.76rem] text-muted">No trading bot subscriptions.</p>:<div className="space-y-2">{botSubs.filter((s)=>s.kind==='bot').slice(0,8).map((s)=>(<div key={s.id} className="flex flex-col gap-2 rounded-xl border border-line/70 bg-ink-2/30 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-[0.8rem] font-semibold text-fg">{s.name}</p><p className="text-[0.68rem] text-muted">{formatMoney(s.amountCents)} - {formatDate(s.startedAt)}{s.endsAt ? " to "+formatDate(s.endsAt):""}</p></div><StatusBadge status={s.status} /></div>))}</div>}</div>
                <div><p className="mb-2 text-[0.72rem] font-semibold text-soft">Copy trading</p>{copySubs.length===0?<p className="text-[0.76rem] text-muted">No copy trading subscriptions.</p>:<div className="space-y-2">{copySubs.slice(0,8).map((s)=>(<div key={s.id} className="flex flex-col gap-2 rounded-xl border border-line/70 bg-ink-2/30 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-[0.8rem] font-semibold text-fg">{s.leaderName}</p><p className="text-[0.68rem] text-muted">Allocation {formatMoney(s.allocationCents)} - started {formatDate(s.startedAt)}</p></div><StatusBadge status={s.status} /></div>))}</div>}</div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Recent ledger activity" subtitle="Client cash account postings" />
            <CardBody className="px-0 pb-0">
              {transactions.length === 0 ? (
                <p className="px-5 pb-6 text-[0.82rem] text-muted">No ledger postings yet.</p>
              ) : (
                <div className="divide-y divide-line/70">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center gap-3 px-5 py-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-ink-2/70 text-muted">
                        <Icon name="Receipt" size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.78rem] font-semibold text-fg">{titleCase(tx.type)}</p>
                        <p className="truncate text-[0.66rem] text-muted">
                          {formatDateTime(tx.createdAt)} · {tx.reference ?? "no reference"}
                        </p>
                      </div>
                      <span
                        className={
                          tx.amountCents >= 0
                            ? "tabular text-[0.78rem] font-bold text-teal"
                            : "tabular text-[0.78rem] font-bold text-rose"
                        }
                      >
                        {tx.amountCents >= 0 ? "+" : "-"}
                        {formatMoney(Math.abs(tx.amountCents))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Sessions" subtitle="Recent client sign-ins" />
            <CardBody className="px-0 pb-0">
              {sessions.length === 0 ? (
                <p className="px-5 pb-6 text-[0.82rem] text-muted">No sessions recorded.</p>
              ) : (
                <div className="divide-y divide-line/70">
                  {sessions.map((s) => {
                    const active = !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now();
                    return (
                      <div key={s.id} className="flex items-center gap-3 px-5 py-2.5">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-ink-2/70 text-muted">
                          <Icon name="Globe" size={13} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.76rem] font-medium text-soft">{s.ip ?? "unknown IP"}</p>
                          <p className="truncate text-[0.64rem] text-muted">
                            {s.userAgent?.slice(0, 62) ?? "unknown device"}
                          </p>
                        </div>
                        <Badge tone={active ? "teal" : "neutral"} dot={active}>
                          {active ? "Active" : "Ended"}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Account controls" subtitle="Status, notes and support access" />
            <CardBody>
              <UserActions
                userId={user.id}
                userEmail={user.email}
                status={user.status}
                notes={profileRow?.adminNotes ?? user.adminNotes}
                canWrite={canWrite}
                profile={{
                  firstName: user.firstName,
                  lastName: user.lastName,
                  displayName: user.displayName,
                  phone: user.phone,
                  country: user.country,
                }}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Identity verification"
              subtitle={kyc ? `Application ${kyc.status.replace(/_/g, " ")}` : "No application submitted"}
              action={kyc && <Badge tone={kyc.status === "approved" ? "teal" : kyc.status === "rejected" ? "rose" : "gold"}>{titleCase(kyc.status)}</Badge>}
            />
            <CardBody className="space-y-3">
              <div className="space-y-2.5">
                {checklist.map((item) => (
                  <div key={item.label} className="flex items-center gap-2.5 text-[0.78rem]">
                    <span
                      className={
                        item.done
                          ? "grid h-5 w-5 place-items-center rounded-full bg-teal/15 text-teal ring-1 ring-teal/20"
                          : "grid h-5 w-5 place-items-center rounded-full border border-line bg-ink-2 text-muted"
                      }
                    >
                      <Icon name={item.done ? "Check" : "Clock"} size={11} />
                    </span>
                    <span className={item.done ? "text-soft" : "text-muted"}>{item.label}</span>
                  </div>
                ))}
              </div>

              {kyc && (
                <div className="rounded-xl border border-line bg-ink-2/40 p-3 text-[0.72rem] text-soft">
                  <p>
                    {kyc.firstName} {kyc.lastName} · {kyc.documentType.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {kyc.country} · Submitted {kyc.submittedAt ? formatDateTime(kyc.submittedAt) : "-"}
                  </p>
                  {kyc.decisionReason && (
                    <p className="mt-2 text-rose">Decision note: {kyc.decisionReason}</p>
                  )}
                </div>
              )}

              {docs.length > 0 && <KycDocumentGallery documents={docs} compact />}

              <Link
                href={`/admin/kyc?status=all&q=${encodeURIComponent(user.email)}`}
                className="inline-flex items-center gap-1.5 text-[0.74rem] font-semibold text-brand-soft hover:underline"
              >
                Open in KYC queue <Icon name="ArrowRight" size={13} />
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Profile" subtitle="Account fields" />
            <CardBody className="space-y-2.5">
              {[
                { label: "First name", value: user.firstName || "—" },
                { label: "Last name", value: user.lastName || "—" },
                { label: "Username", value: user.username ?? "—" },
                { label: "Referral ID", value: user.referralId ?? "—" },
                { label: "Country", value: user.country || "—" },
                { label: "User ID", value: user.id },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                  <span className="shrink-0 text-[0.74rem] text-muted">{row.label}</span>
                  <span className="min-w-0 break-all text-right text-[0.76rem] font-medium text-fg">{row.value}</span>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
