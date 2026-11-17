"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export function DepositDecisionActions({
  requestId,
  hasProof,
  reference,
}: {
  requestId: string;
  hasProof: boolean;
  reference: string;
}) {
  const action = useAdminAction();
  const [reason, setReason] = useState("");

  function decide(decision: "approved" | "rejected") {
    if (decision === "rejected" && !reason.trim()) {
      action.setNotice({
        tone: "error",
        title: "Reason required",
        message: "Provide a decision note before rejecting a deposit.",
      });
      return;
    }
    void action.run(
      `/api/admin/deposits/${requestId}/decision`,
      { method: "POST", body: JSON.stringify({ decision, reason }) },
      {
        success:
          decision === "approved"
            ? "Deposit approved and credited through the ledger."
            : "Deposit rejected.",
        reason: `Deposit decision for ${reference}`,
        onSuccess: () => setReason(""),
      },
    );
  }

  return (
    <div className="space-y-2">
      <ActionFeedback action={action} />
      {!hasProof && (
        <p className="rounded-lg border border-gold/25 bg-gold/[0.06] px-2.5 py-2 text-[0.7rem] text-gold/90">
          No proof of payment is attached. Approve only after verifying the transfer externally.
        </p>
      )}
      <label htmlFor={`deposit-reason-${requestId}`} className="block text-[0.72rem] font-medium text-soft">
        Decision note
      </label>
      <textarea
        id={`deposit-reason-${requestId}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Verification steps, reference checks or rejection reason"
        rows={3}
        maxLength={500}
        className="w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.78rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none"
      />
      <div className="flex gap-2">
        <Button type="button" variant="success" size="sm" className="flex-1" loading={action.busy} onClick={() => decide("approved")}>
          <Icon name="Check" size={14} /> Approve
        </Button>
        <Button type="button" variant="danger" size="sm" className="flex-1" loading={action.busy} onClick={() => decide("rejected")}>
          <Icon name="X" size={14} /> Reject
        </Button>
      </div>
      <p className="text-[0.64rem] leading-relaxed text-muted">
        When dual control is enabled this request is queued for a second staff member before any
        balance changes.
      </p>
    </div>
  );
}
