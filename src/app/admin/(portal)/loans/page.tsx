import type { Metadata } from "next";
import { AdminEmpty, AdminFilterTabs, AdminPageHeader, StatusPill } from "@/components/admin/admin-ui";
import { Card, CardBody, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listLoanQueue } from "@/lib/loans";
import { formatDateTime, formatMoney } from "@/lib/utils";
import { LoanDecisionActions } from "./loan-actions";
import { LoanDisburseAction } from "./loan-disburse-action";

export const metadata: Metadata = { title: "Loans" };

const FILTERS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "disbursed", label: "Disbursed" },
];

export default async function AdminLoansPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireStaffPermission("loans.review");
  const sp = await searchParams;
  const db = await getDb();
  const status = sp.status ?? "all";
  const loans = await listLoanQueue(db, status);
  const pending = loans.filter((loan) => loan.status === "pending").length;
  const approved = loans.filter((loan) => loan.status === "approved").length;
  const total = loans.reduce((sum, loan) => sum + loan.amountCents, 0);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Credit & financing"
        title="Loan applications"
        description="Review loan applications. Approvals are recorded with a decision note and can be disbursed through the ledger after a second staff member checks the request."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Applications in view" value={String(loans.length)} icon={<Icon name="Banknote" size={17} />} />
        <Stat label="Pending" value={String(pending)} tone="gold" icon={<Icon name="Clock" size={17} />} />
        <Stat label="Approved" value={String(approved)} tone="up" icon={<Icon name="CheckCircle2" size={17} />} />
        <Stat label="Value in view" value={formatMoney(total)} icon={<Icon name="Gauge" size={17} />} />
      </div>

      <Card>
        <AdminFilterTabs items={FILTERS} active={status} basePath="/admin/loans" />
        <CardBody className="px-0 pb-0">
          {loans.length === 0 ? (
            <AdminEmpty icon="Inbox" title="No loan applications in this view" description="Choose another status to see more applications." />
          ) : (
            <div className="min-w-0 max-w-full overflow-x-auto">
              <table className="w-full min-w-[960px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                    <th scope="col" className="px-5 py-2.5 font-semibold">Submitted</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Applicant</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Facility</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Amount</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Purpose</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-semibold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {loans.map((loan) => (
                    <tr key={loan.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 text-[0.72rem] text-muted">{formatDateTime(loan.createdAt)}</td>
                      <td className="px-3 py-3">
                        <p className="text-[0.78rem] font-semibold text-fg">{loan.displayName || loan.userEmail || loan.userId}</p>
                        <p className="text-[0.66rem] text-muted">{loan.userEmail}</p>
                      </td>
                      <td className="px-3 py-3 text-[0.74rem] text-soft">
                        {loan.facilityType} · {loan.durationMonths} months
                      </td>
                      <td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-fg">{formatMoney(loan.amountCents)}</td>
                      <td className="max-w-[240px] truncate px-3 py-3 text-[0.72rem] text-muted" title={loan.purpose}>{loan.purpose}</td>
                      <td className="px-3 py-3"><StatusPill status={loan.status} /></td>
                      <td className="px-5 py-3 text-right">
                        {loan.status === "pending" ? (
                          <LoanDecisionActions id={loan.id} />
                        ) : loan.status === "approved" ? (
                          <div className="flex flex-col items-end gap-1">
                            <LoanDisburseAction id={loan.id} />
                            <span className="text-[0.66rem] text-muted">Approved - disburse to credit balance</span>
                          </div>
                        ) : (
                          <span className="text-[0.7rem] text-muted">{loan.status === "disbursed" ? "Funds disbursed" : (loan.decisionReason || "—")}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
