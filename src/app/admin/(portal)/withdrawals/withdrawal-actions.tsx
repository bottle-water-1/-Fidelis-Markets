"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";

export function WithdrawalDecisionActions({
  requestId,
  status,
  canReview,
  canIssueCode,
}: {
  requestId: string;
  status: string;
  canReview: boolean;
  canIssueCode: boolean;
}) {
  const [reason, setReason] = useState("");
  const decisionAction = useAdminAction();
  const codeAction = useAdminAction();

  function decide(decision: "approved" | "rejected") {
    const trimmed = reason.trim();
    if (decision === "rejected" && !trimmed) {
      decisionAction.setNotice({
        tone: "error",
        title: "Reason required",
        message: "Provide a reason when rejecting a withdrawal.",
      });
      return;
    }
    void decisionAction.run(
      `/api/admin/withdrawals/${requestId}/decision`,
      { method: "POST", body: JSON.stringify({ decision, reason: trimmed }) },
      {
        reason: `Withdrawal ${decision} for ${requestId}`,
        success: decision === "approved" ? "Withdrawal approved and queued for settlement." : "Withdrawal rejected and funds refunded.",
        pendingMessage: "The withdrawal decision was submitted for a second staff member's approval. No payout change has been applied yet.",
      },
    );
  }

  function issueCode() {
    void codeAction.run(
      `/api/admin/withdrawals/${requestId}/issue-code`,
      { method: "POST", body: "{}" },
      {
        reason: `Issue verification code for withdrawal ${requestId}`,
        success: "A new verification code was issued for this request.",
        onSuccess: () => setReason(""),
      },
    );
  }

  if (status === "pending" && canReview) {
    return (
      <div className="space-y-2">
        <label className="sr-only" htmlFor={`withdrawal-reason-${requestId}`}>
          Decision note for withdrawal {requestId}
        </label>
        <textarea
          id={`withdrawal-reason-${requestId}`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Decision note (required for rejection)"
          rows={3}
          maxLength={500}
          className="w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.78rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none"
        />
        <ActionFeedback action={decisionAction} />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="success"
            size="sm"
            className="flex-1"
            loading={decisionAction.busy}
            disabled={decisionAction.busy}
            onClick={() => decide("approved")}
          >
            Approve payout
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            className="flex-1"
            loading={decisionAction.busy}
            disabled={decisionAction.busy}
            onClick={() => decide("rejected")}
          >
            Reject &amp; refund
          </Button>
        </div>
      </div>
    );
  }

  if (status === "awaiting_code" && canIssueCode) {
    return (
      <div className="space-y-2">
        <ActionFeedback action={codeAction} />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="w-full"
          loading={codeAction.busy}
          disabled={codeAction.busy}
          onClick={issueCode}
        >
          Issue / reissue verification code
        </Button>
        <p className="text-[0.68rem] text-muted">
          Verification codes are delivered through the client&apos;s verified channel. They are never displayed or stored here.
          The request moves to pending review once the client verifies the code.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line/70 bg-ink/40 p-3 text-[0.72rem] text-muted">
      {!canReview && !canIssueCode
        ? "Your role cannot take actions on withdrawals."
        : status === "awaiting_code"
          ? "Waiting for the client to verify their code."
          : "No actions are available for this status."}
    </div>
  );
}
