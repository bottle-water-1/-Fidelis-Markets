import type { Metadata } from "next";
import { AdminEmpty, AdminFilterTabs, AdminPageHeader, StatusPill } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { formatDateTime, formatMoney } from "@/lib/utils";
import { listWithdrawalQueue, withdrawalStats } from "@/lib/withdrawals";
import { withdrawalMethodLabel } from "@/lib/withdrawal-methods";
import { WithdrawalDecisionActions } from "./withdrawal-actions";

export const metadata: Metadata = { title: "Withdrawal reviews" };

const FILTERS = [
  { value: "open", label: "Open" },
  { value: "awaiting_code", label: "Awaiting code" },
  { value: "pending", label: "Pending review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

export default async function AdminWithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await requireStaffPermission("withdrawals.review");
  const sp = await searchParams;
  const db = await getDb();
  const status = sp.status ?? "open";
  const q = sp.q ?? "";
  const { requests } = await listWithdrawalQueue(db, { status, search: q, limit: 50 });
  const stats = await withdrawalStats(db);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Finance"
        title="Withdrawal requests"
        description="Track held funds, issue verification codes, and approve or reject payouts. Approvals settle from locked funds; rejections refund the client's cash balance through the ledger."
        badges={<Badge tone="neutral">Review access</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Pending review" value={String(stats.pending)} tone="gold" icon={<Icon name="Clock" size={17} />} />
        <Stat label="Awaiting code" value={String(stats.awaitingCode)} icon={<Icon name="Lock" size={17} />} />
        <Stat label="Approved volume" value={formatMoney(stats.approvedAmountCents)} tone="up" icon={<Icon name="ArrowUpFromLine" size={17} />} />
        <Stat label="Total requests" value={String(stats.total)} icon={<Icon name="Receipt" size={17} />} />
      </div>

      <Card>
        <AdminFilterTabs items={FILTERS} active={status} basePath="/admin/withdrawals" extraParams={{ q }} />
        <CardBody className="space-y-3">
          {requests.length === 0 ? (
            <AdminEmpty
              icon="Inbox"
              title="No withdrawal requests match this view"
              description="Change the status filter or search term to see other requests."
            />
          ) : (
            requests.map((request) => (
              <article key={request.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[0.88rem] font-semibold text-fg">{formatMoney(request.amountCents)}</p>
                      <StatusPill status={request.status} />
                      <span className="rounded-md border border-line px-1.5 py-0.5 text-xs text-muted">
                        {withdrawalMethodLabel(request.method)}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.72rem] text-muted">
                      {request.displayName} · {request.userEmail} · Ref {request.reference}
                    </p>
                    <p className="mt-1 text-[0.68rem] text-muted">
                      Created {formatDateTime(request.createdAt)}
                      {request.reviewedAt ? ` · Reviewed ${formatDateTime(request.reviewedAt)}` : ""}
                    </p>
                    <p className="mt-2 text-[0.72rem] text-soft">
                      <span className="font-medium text-fg">Destination:</span> {request.destination}
                    </p>
                    {request.decisionReason && (
                      <p className="mt-1 text-[0.72rem] text-soft">
                        <span className="font-medium text-fg">Decision note:</span> {request.decisionReason}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2 text-[0.68rem]">
                      {request.holdTransactionId && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-gold/20 bg-gold/5 px-2 py-1 text-gold/90">
                          <Icon name="Lock" size={12} /> Hold placed
                        </span>
                      )}
                      {request.codeVerifiedAt && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-teal/20 bg-teal/5 px-2 py-1 text-teal">
                          <Icon name="ShieldCheck" size={12} /> Code verified
                        </span>
                      )}
                      {request.settleTransactionId && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-teal/20 bg-teal/5 px-2 py-1 text-teal">
                          <Icon name="CheckCircle2" size={12} /> Settled
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-full shrink-0 lg:w-[340px]">
                    <WithdrawalDecisionActions
                      requestId={request.id}
                      status={request.status}
                      canReview
                      canIssueCode
                    />
                  </div>
                </div>
              </article>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
