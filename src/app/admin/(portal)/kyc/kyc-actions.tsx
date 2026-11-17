"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const RESUBMISSION_REASON =
  "Additional information required. Please correct and resubmit your identity documents.";

export function KycDecisionActions({ applicationId }: { applicationId: string }) {
  const action = useAdminAction();
  const [reason, setReason] = useState("");

  function decide(decision: "approved" | "rejected") {
    if (decision === "rejected" && !reason.trim()) {
      action.setNotice({
        tone: "error",
        title: "Reason required",
        message: "Provide a decision note before rejecting an application.",
      });
      return;
    }
    void action.run(
      `/api/admin/kyc/${applicationId}/decision`,
      { method: "POST", body: JSON.stringify({ decision, reason }) },
      {
        success:
          decision === "approved"
            ? "Identity application approved."
            : "Application rejected and the client has been notified.",
        reason: `KYC decision for application ${applicationId}`,
        onSuccess: () => setReason(""),
      },
    );
  }

  function requestResubmission() {
    const next = reason.trim() || RESUBMISSION_REASON;
    setReason(next);
    void action.run(
      `/api/admin/kyc/${applicationId}/decision`,
      { method: "POST", body: JSON.stringify({ decision: "rejected", reason: next }) },
      {
        success: "Resubmission requested with a structured decision note.",
        reason: `Resubmission request for application ${applicationId}`,
        onSuccess: () => setReason(""),
      },
    );
  }

  return (
    <div className="space-y-2">
      <ActionFeedback action={action} />
      <label htmlFor={`kyc-reason-${applicationId}`} className="block text-[0.72rem] font-medium text-soft">
        Decision reason
      </label>
      <textarea
        id={`kyc-reason-${applicationId}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Describe what was checked or why the submission is rejected"
        rows={3}
        maxLength={500}
        className="w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.78rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="success" size="sm" className="flex-1" loading={action.busy} onClick={() => decide("approved")}>
          <Icon name="Check" size={14} /> Approve
        </Button>
        <Button type="button" variant="danger" size="sm" className="flex-1" loading={action.busy} onClick={() => decide("rejected")}>
          <Icon name="X" size={14} /> Reject
        </Button>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        loading={action.busy}
        onClick={requestResubmission}
      >
        <Icon name="RotateCcw" size={14} /> Request resubmission
      </Button>
      <p className="text-[0.64rem] leading-relaxed text-muted">
        A resubmission request records a rejection with a structured note; the client can submit a new
        application. Document link issuance is audited separately.
      </p>
    </div>
  );
}
