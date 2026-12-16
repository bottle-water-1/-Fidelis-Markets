"use client";

import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";

export function LoanDisburseAction({ id }: { id: string }) {
  const action = useAdminAction();
  return (
    <div className="flex flex-col items-end gap-1.5">
      <ActionFeedback action={action} />
      <Button
        type="button"
        size="sm"
        loading={action.busy}
        disabled={action.busy}
        onClick={() =>
          void action.run(
            `/api/admin/loans/${id}/disburse`,
            { method: "POST", body: JSON.stringify({}) },
            {
              reason: `Disburse loan ${id}`,
              success: "Loan disbursed. The amount has been credited to the member's cash balance.",
              pendingMessage: "Disbursement was submitted for a second staff member's approval. No funds were moved yet.",
            },
          )
        }
      >
        Disburse
      </Button>
    </div>
  );
}
