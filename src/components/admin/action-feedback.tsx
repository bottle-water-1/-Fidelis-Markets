"use client";

import { AdminNotice } from "@/components/admin/admin-notice";
import { StepUpDialog } from "@/components/admin/step-up-dialog";
import type { AdminAction } from "@/components/admin/use-admin-action";

/** Renders notices and the step-up dialog for a `useAdminAction` instance. */
export function ActionFeedback({ action }: { action: AdminAction }) {
  return (
    <>
      <AdminNotice notice={action.notice} onDismiss={action.dismissNotice} />
      <StepUpDialog
        open={Boolean(action.stepUp)}
        reason={action.stepUp?.reason}
        onClose={action.closeStepUp}
        onSuccess={action.stepUp?.retry}
      />
    </>
  );
}
