import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { UserActions } from "@/components/admin/user-actions";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { sessions as sessionsTable, users as usersTable } from "@/db/schema";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCurrentKycApplication } from "@/lib/kyc";
import { listUserTransactions, userCashBalanceCents } from "@/lib/ledger";
import { can } from "@/lib/rbac";
import { findUserById } from "@/lib/users";
import { formatDate, formatDateTime, formatMoney, titleCase } from "@/lib/utils";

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

  const [balance, transactions, kyc, sessions] = await Promise.all([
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
  ]);

  const activeSessions = sessions.filter(
    (s) => !s.revokedAt && s.expiresAt.getTime() > Date.now(),
  ).length;

  const docs = kyc?.documents ?? [];
  const hasIdentityDoc = docs.some((doc) => /passport|national_id|drivers_license|identity/.test(doc.kind));
  const hasAddressDoc = docs.some((doc) => /address|utility|proof/.test(doc.kind));
  const checklist = [
    { label: "Email address verified", done: Boolean(user.emailVerifiedAt) },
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
        <span className="text-soft">{user.displayName || user.email}</span>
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
        <Stat label="Cash balance" value={formatMoney(balance)} sub="USD · cash ledger" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Ledger postings" value={String(transactions.length)} sub="Most recent 10" icon={<Icon name="Receipt" size={17} />} />
        <Stat label="Active sessions" value={String(activeSessions)} sub="Client audience" icon={<Icon name="Globe" size={17} />} tone="gold" />
        <Stat label="Member since" value={formatDate(user.createdAt)} sub={user.country || "Country not set"} icon={<Icon name="Clock" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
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
                        <p className="truncate text-[0.78rem] font-semibold text-white">{titleCase(tx.type)}</p>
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
                        {tx.amountCents >= 0 ? "+" : "−"}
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

        <div className="space-y-4">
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
                    {kyc.country} · Submitted {kyc.submittedAt ? formatDateTime(kyc.submittedAt) : "—"}
                  </p>
                  {kyc.decisionReason && (
                    <p className="mt-2 text-rose">Decision note: {kyc.decisionReason}</p>
                  )}
                </div>
              )}

              {docs.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {docs.map((doc) => (
                    <a
                      key={doc.id}
                      href={`/api/admin/documents/sign?path=${encodeURIComponent(doc.storageKey ?? doc.fileName)}&inline=1`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-ink/60 px-2.5 py-1.5 text-[0.68rem] font-medium text-soft hover:border-line-2 hover:text-white"
                    >
                      <Icon name="FileText" size={12} /> {titleCase(doc.side)} · {titleCase(doc.kind)}
                    </a>
                  ))}
                </div>
              )}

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
                  <span className="text-[0.74rem] text-muted">{row.label}</span>
                  <span className="truncate text-[0.76rem] font-medium text-white">{row.value}</span>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
