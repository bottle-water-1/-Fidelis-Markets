import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { AdminEmpty, AdminFilterTabs, AdminPageHeader } from "@/components/admin/admin-ui";
import { KycDocumentGallery } from "@/components/admin/kyc-document-gallery";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { kycStats, listKycQueue } from "@/lib/kyc";
import { formatDateTime, titleCase } from "@/lib/utils";
import { KycDecisionActions } from "./kyc-actions";

export const metadata: Metadata = { title: "KYC reviews" };

const FILTERS = [
  { value: "open", label: "Open" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default async function AdminKycPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await requireStaffPermission("kyc.review");
  const sp = await searchParams;
  const db = await getDb();
  const status = sp.status ?? "open";
  const q = (sp.q ?? "").trim();
  const { applications } = await listKycQueue(db, { status, search: q, limit: 50 });
  const stats = await kycStats(db);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Compliance"
        title="KYC review queue"
        description="Review identity submissions, inspect uploaded documents and record approval or rejection decisions."
        badges={<Badge tone="teal" dot>Review access</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Pending review" value={String(stats.pending)} tone="gold" icon={<Icon name="Clock" size={17} />} />
        <Stat label="Approved" value={String(stats.approved)} tone="up" icon={<Icon name="ShieldCheck" size={17} />} />
        <Stat label="Rejected" value={String(stats.rejected)} tone="down" icon={<Icon name="AlertCircle" size={17} />} />
        <Stat label="Approval rate" value={`${stats.approvalRate}%`} icon={<Icon name="Gauge" size={17} />} />
      </div>

      <Card>
        <AdminFilterTabs items={FILTERS} active={status} basePath="/admin/kyc" extraParams={{ q }} />
        <div className="flex items-center gap-2 border-b border-line/70 px-3 py-3">
          <form action="/admin/kyc" className="flex flex-1 items-center gap-2">
            <label htmlFor="kyc-search" className="sr-only">Search applications</label>
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-ink-2/80 px-3 focus-within:border-brand/60">
              <Icon name="Search" size={14} className="text-muted" />
              <input
                id="kyc-search"
                name="q"
                defaultValue={q}
                placeholder="Search by name or email"
                className="h-9 w-full bg-transparent text-[0.78rem] text-fg placeholder:text-muted/70 focus:outline-none"
              />
            </div>
            <input type="hidden" name="status" value={status} />
            <Button type="submit" size="sm" variant="secondary">Search</Button>
          </form>
        </div>
        <CardBody className="space-y-3">
          {applications.length === 0 ? (
            <AdminEmpty icon="Fingerprint" title="No applications match this filter" description="Try a different status or search term." />
          ) : (
            applications.map((app) => (
              <div key={app.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[0.88rem] font-semibold text-fg">
                        {app.firstName} {app.lastName}
                      </p>
                      <Badge
                        tone={app.status === "approved" ? "teal" : app.status === "rejected" ? "rose" : "gold"}
                        dot
                      >
                        {titleCase(app.status)}
                      </Badge>
                      {app.resubmissionCount > 0 && (
                        <Badge tone="neutral">Resubmission #{app.resubmissionCount}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-[0.72rem] text-muted">
                      {app.email} · {titleCase(app.documentType)} · {app.country}, {app.nationality}
                    </p>
                    <p className="mt-1 text-[0.68rem] text-muted">
                      Submitted {app.submittedAt ? formatDateTime(app.submittedAt) : "—"} ·{" "}
                      {app.documentCount} document(s)
                    </p>
                    {app.decisionReason && (
                      <p className="mt-2 text-[0.74rem] text-soft">
                        <span className="font-medium text-fg">Decision note:</span>{" "}
                        {app.decisionReason}
                      </p>
                    )}
                    <div className="mt-3 max-w-2xl">
                      <KycDocumentGallery documents={app.documents} />
                    </div>
                  </div>
                  <div className="shrink-0 lg:w-[320px]">
                    {app.status === "submitted" || app.status === "in_review" ? (
                      <KycDecisionActions applicationId={app.id} />
                    ) : (
                      <div className="rounded-xl border border-line/70 bg-ink/40 p-3 text-[0.72rem] text-muted">
                        No actions available for this status.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
