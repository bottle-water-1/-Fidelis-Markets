"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export function ImpersonateButton({
  userId,
  label = "View as user",
}: {
  userId: string;
  label?: string;
}) {
  const router = useRouter();
  const action = useAdminAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 8) return;
    void action.run(
      "/api/admin/impersonation",
      {
        method: "POST",
        body: JSON.stringify({ userId, reason: reason.trim() }),
      },
      {
        reason: `View as user ${userId}`,
        success: "View-as session started.",
        onSuccess: () => {
          setOpen(false);
          router.push("/dashboard");
        },
      },
    );
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen((v) => !v)}>
        <Icon name="Eye" size={14} /> {label}
      </Button>
      {open && (
        <form
          onSubmit={submit}
          className="mt-2 space-y-2 rounded-xl border border-gold/25 bg-gold/[0.05] p-3"
        >
          <label
            htmlFor={`view-as-reason-${userId}`}
            className="block text-[0.74rem] font-medium text-soft"
          >
            Reason for impersonation
          </label>
          <textarea
            id={`view-as-reason-${userId}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            minLength={8}
            maxLength={500}
            required
            placeholder="e.g. Investigating support ticket SUP-1234"
            className="w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.78rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" loading={action.busy} disabled={reason.trim().length < 8}>
              Start audited session
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          <p className="text-[0.66rem] leading-relaxed text-muted">
            A view-as session grants the client app view only — never admin privileges. The reason,
            actor and IP are written to the audit log.
          </p>
        </form>
      )}
      <div className="mt-2">
        <ActionFeedback action={action} />
      </div>
    </>
  );
}
