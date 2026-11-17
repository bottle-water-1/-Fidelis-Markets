import type { Metadata } from "next";
import { AdminEmpty, AdminPageHeader, AdminSection } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listPendingApprovals } from "@/lib/hardening";
import { formatDateTime, titleCase } from "@/lib/utils";
import { ApprovalActions } from "./approval-actions";

export const metadata: Metadata = { title: "Approvals" };

export default async function AdminApprovalsPage() {
  await requireStaffPermission("ledger.adjust");
  const db = await getDb();
  const approvals = await listPendingApprovals(db);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Maker / checker"
        title="Approvals"
        description="Financial changes requested by another staff member wait here until a checker with the matching permission approves them."
        badges={<Badge tone="gold" dot>{approvals.length} pending</Badge>}
      />

      <AdminSection
        title="Pending requests"
        subtitle="The maker cannot approve their own request. Decisions are audited."
        icon={<Icon name="CheckCircle2" size={16} />}
        bodyClassName="space-y-3"
      >
        {approvals.length === 0 ? (
          <AdminEmpty
            icon="CheckCircle2"
            title="All caught up"
            description="When dual control is enabled, queued financial mutations appear here."
          />
        ) : (
          approvals.map((approval) => (
            <article
              key={approval.id}
              className="flex flex-col gap-4 rounded-xl border border-line bg-ink/40 p-4 lg:flex-row lg:items-start lg:justify-between"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{titleCase(approval.kind)}</Badge>
                  <Badge tone="neutral">{titleCase(approval.targetType)}</Badge>
                  <span className="font-mono text-[0.68rem] text-muted">{approval.id.slice(0, 8)}</span>
                </div>
                <p className="text-[0.84rem] text-white">
                  Requested by <span className="font-semibold">{approval.makerName}</span>
                  {approval.targetId ? (
                    <> for <span className="font-mono text-[0.72rem] text-brand-soft">{approval.targetId.slice(0, 16)}</span></>
                  ) : null}
                </p>
                <p className="text-[0.68rem] text-muted">Created {formatDateTime(approval.createdAt)}</p>
                <pre className="max-h-32 overflow-auto rounded-lg border border-line/60 bg-ink-2/70 p-2 text-[0.66rem] leading-relaxed text-soft">
                  {JSON.stringify(approval.payload, null, 2)}
                </pre>
              </div>
              <ApprovalActions id={approval.id} />
            </article>
          ))
        )}
      </AdminSection>
    </div>
  );
}
