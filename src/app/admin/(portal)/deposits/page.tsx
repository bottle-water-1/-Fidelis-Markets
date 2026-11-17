import type { Metadata } from "next";
import { AdminEmpty, AdminFilterTabs, AdminPageHeader, StatusPill } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { depositStats, DEPOSIT_METHOD_LABELS, listDepositQueue } from "@/lib/deposits";
import { formatDateTime, formatMoney } from "@/lib/utils";
import { DepositDecisionActions } from "./deposit-actions";

export const metadata: Metadata = { title: "Deposit reviews" };

const FILTERS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

export default async function AdminDepositsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await requireStaffPermission("deposits.review");
  const sp = await searchParams;
  const db = await getDb();
  const status = sp.status ?? "pending";
  const q = sp.q ?? "";
  const { requests } = await listDepositQueue(db, { status, search: q, limit: 50 });
  const stats = await depositStats(db);

  const duplicateCounts = new Map<string, number>();
  for (const request of requests) {
    const key = `${request.amountCents}:${request.method}`;
    duplicateCounts.set(key, (duplicateCounts.get(key) ?? 0) + 1);
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Finance"
        title="Deposit requests"
        description="Review proof-of-payment submissions. Approval credits the client's simulated cash balance and writes a double-entry ledger transaction. Rejections are recorded with a decision note."
        badges={<Badge tone="neutral">Review access</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Pending" value={String(stats.pending)} tone="gold" icon={<Icon name="Clock" size={17} />} />
        <Stat label="Approved volume" value={formatMoney(stats.approvedAmountCents)} tone="up" icon={<Icon name="ArrowDownToLine" size={17} />} />
        <Stat label="Total requests" value={String(stats.total)} icon={<Icon name="Receipt" size={17} />} />
      </div>

      <Card>
        <AdminFilterTabs
          items={FILTERS}
          active={status}
          basePath="/admin/deposits"
          extraParams={{ q }}
        />
        <CardBody className="space-y-3">
          {requests.length === 0 ? (
            <AdminEmpty
              icon="Inbox"
              title="No deposit requests match this view"
              description="Change the status filter or search term to see other submissions."
            />
          ) : (
            requests.map((request) => {
              const duplicates = duplicateCounts.get(`${request.amountCents}:${request.method}`) ?? 0;
              return (
                <article key={request.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.88rem] font-semibold text-white">{formatMoney(request.amountCents)}</p>
                        <StatusPill status={request.status} />
                        <span className="rounded-md border border-line px-1.5 py-0.5 text-[0.62rem] font-medium uppercase tracking-wide text-muted">
                          {DEPOSIT_METHOD_LABELS[request.method] ?? request.method.replace(/_/g, " ")}
                        </span>
                        {duplicates > 1 && (
                          <Badge tone="gold" dot>
                            {duplicates} with same amount and method
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-[0.72rem] text-muted">
                        {request.displayName} · {request.userEmail} · Ref {request.reference}
                      </p>
                      <p className="mt-1 text-[0.68rem] text-muted">
                        Submitted {formatDateTime(request.createdAt)}
                        {request.reviewedAt ? ` · Reviewed ${formatDateTime(request.reviewedAt)}` : ""}
                      </p>
                      {request.clientNote && (
                        <p className="mt-2 text-[0.72rem] text-soft">
                          <span className="font-medium text-white">Client note:</span> {request.clientNote}
                        </p>
                      )}
                      {request.decisionReason && (
                        <p className="mt-1 text-[0.72rem] text-soft">
                          <span className="font-medium text-white">Decision note:</span> {request.decisionReason}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {request.proofKey ? (
                          <a
                            href={`/api/admin/documents/sign?path=${encodeURIComponent(request.proofKey)}&inline=1`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-ink/60 px-2.5 py-1.5 text-[0.7rem] font-medium text-soft transition-colors hover:border-line-2 hover:text-white"
                          >
                            <Icon name="FileText" size={13} />
                            View proof{request.proofFileName ? ` (${request.proofFileName})` : ""}
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-line/60 px-2.5 py-1.5 text-[0.7rem] text-muted">
                            <Icon name="AlertCircle" size={13} /> No proof uploaded
                          </span>
                        )}
                        {request.ledgerTransactionId && (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal/20 bg-teal/5 px-2.5 py-1.5 text-[0.7rem] text-teal">
                            <Icon name="CheckCircle2" size={13} /> Credited to ledger
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full shrink-0 lg:w-[320px]">
                      {request.status === "pending" ? (
                        <DepositDecisionActions
                          requestId={request.id}
                          hasProof={Boolean(request.proofKey)}
                          reference={request.reference}
                        />
                      ) : (
                        <div className="rounded-xl border border-line/70 bg-ink/40 p-3 text-[0.72rem] text-muted">
                          This request is {request.status.replace(/_/g, " ")}. No further decision is available.
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </CardBody>
      </Card>
    </div>
  );
}
