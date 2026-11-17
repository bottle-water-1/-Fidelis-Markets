"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export function ApprovalActions({ id }: { id: string }) {
  const action = useAdminAction();
  const [reason, setReason] = useState("");

  function decide(decision: "approved" | "rejected") {
    if (decision === "rejected" && !reason.trim()) {
      action.setNotice({
        tone: "error",
        title: "Reason required",
        message: "Add a short note before rejecting an approval request.",
      });
      return;
    }
    void action.run(`/api/admin/approvals/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision, reason }),
    }, {
      success: decision === "approved" ? "Approval applied." : "Request rejected.",
      reason: "Maker/checker approval decision",
      onSuccess: () => setReason(""),
    });
  }

  return (
    <div className="w-full space-y-2 lg:w-[300px]">
      <ActionFeedback action={action} />
      <label htmlFor={`approval-reason-${id}`} className="block text-[0.72rem] font-medium text-soft">
        Decision note
      </label>
      <textarea
        id={`approval-reason-${id}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={2}
        maxLength={500}
        placeholder="Optional context for the audit trail"
        className="w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.76rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none"
      />
      <div className="flex gap-2">
        <Button type="button" variant="success" size="sm" className="flex-1" loading={action.busy} onClick={() => decide("approved")}>
          <Icon name="Check" size={14} /> Approve
        </Button>
        <Button type="button" variant="danger" size="sm" className="flex-1" loading={action.busy} onClick={() => decide("rejected")}>
          <Icon name="X" size={14} /> Reject
        </Button>
      </div>
    </div>
  );
}
