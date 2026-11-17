import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { LoanApplyForm } from "@/components/app/loan-apply-form";

export const metadata: Metadata = { title: "Apply for Credit" };
export default async function LoanApplyPage() {
  await requireUser("/credit/apply");
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Credit & financing</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Apply for credit</h1><p className="mt-1 text-[0.85rem] text-muted">Submit a demo loan application for review. Decisions and disbursements are simulated.</p></div>
      <Card><CardHeader title="Loan application" subtitle="Minimum $1,000 · review in demo workflow" /><CardBody><LoanApplyForm /></CardBody></Card>
    </div>
  );
}
