"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";

export function LoanDecisionActions({ id }: { id: string }) {
  const action = useAdminAction();
  const [reason, setReason] = useState("");

  function decide(decision: "approved" | "rejected") {
    const trimmed = reason.trim();
    if (decision === "rejected" && !trimmed) {
      action.setNotice({
        tone: "error",
        title: "Reason required",
        message: "Provide a reason when rejecting a loan application.",
      });
      return;
    }
    void action.run(
      `/api/admin/loans/${id}/decision`,
      { method: "POST", body: JSON.stringify({ decision, reason: trimmed }) },
      {
        reason: `Loan ${decision} for ${id}`,
        success: decision === "approved" ? "Loan approved. It can be disbursed after the required checks." : "Loan application rejected.",
        pendingMessage: "This decision was submitted for a second staff member's approval. No loan status change has been applied yet.",
        onSuccess: () => setReason(""),
      },
    );
  }

  return (
    <div className="flex min-w-[220px] flex-col items-end gap-1.5">
      <label className="sr-only" htmlFor={`loan-reason-${id}`}>
        Decision reason for loan {id}
      </label>
      <input
        id={`loan-reason-${id}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Reason (required to reject)"
        maxLength={500}
        className="h-8 w-full rounded-lg border border-line bg-ink-2/80 px-2 text-[0.7rem] text-white focus:border-brand/60 focus:outline-none"
      />
      <ActionFeedback action={action} />
      <div className="flex gap-1.5">
        <Button type="button" size="sm" variant="secondary" loading={action.busy} disabled={action.busy} onClick={() => decide("approved")}>
          Approve
        </Button>
        <Button type="button" size="sm" variant="danger" loading={action.busy} disabled={action.busy} onClick={() => decide("rejected")}>
          Reject
        </Button>
      </div>
    </div>
  );
}
