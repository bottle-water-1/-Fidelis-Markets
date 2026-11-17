"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { ImpersonateButton } from "@/components/admin/impersonate-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const STATUSES = ["pending_verification", "active", "restricted", "suspended", "closed"];

export function UserActions({
  userId,
  userEmail,
  status,
  notes,
  canWrite,
  compact = false,
}: {
  userId: string;
  userEmail: string;
  status: string;
  notes: string;
  canWrite: boolean;
  compact?: boolean;
}) {
  const action = useAdminAction();
  const [nextStatus, setNextStatus] = useState(status);
  const [adminNotes, setAdminNotes] = useState(notes);

  function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!canWrite) return;
    void action.run(
      `/api/admin/users/${userId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, adminNotes }),
      },
      { success: "Account status and notes saved.", reason: `Update account ${userEmail}` },
    );
  }

  function forceLogout() {
    void action.run(
      `/api/admin/users/${userId}/sessions`,
      { method: "DELETE" },
      { success: "All client sessions for this account were revoked.", reason: `Log out ${userEmail}` },
    );
  }

  if (!canWrite) {
    return (
      <p className="rounded-xl border border-line/70 bg-ink/40 p-3 text-[0.72rem] text-muted">
        Your role has read-only access to accounts.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <ActionFeedback action={action} />
      <form onSubmit={saveProfile} className="space-y-2">
        <label htmlFor={`status-${userId}`} className="block text-[0.72rem] font-medium text-soft">
          Account status
        </label>
        <select
          id={`status-${userId}`}
          value={nextStatus}
          onChange={(event) => setNextStatus(event.target.value)}
          className="h-10 w-full rounded-xl border border-line bg-ink-2/80 px-3 text-[0.78rem] text-white focus:border-brand/60 focus:outline-none"
        >
          {STATUSES.map((option) => (
            <option key={option} value={option}>
              {option.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        {!compact && (
          <>
            <label htmlFor={`notes-${userId}`} className="block text-[0.72rem] font-medium text-soft">
              Internal notes
            </label>
            <textarea
              id={`notes-${userId}`}
              value={adminNotes}
              onChange={(event) => setAdminNotes(event.target.value)}
              rows={4}
              maxLength={5000}
              placeholder="Compliance context, contact history, review outcomes…"
              className="w-full rounded-xl border border-line bg-ink-2/80 px-3 py-2 text-[0.78rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none"
            />
          </>
        )}
        <Button type="submit" size="sm" loading={action.busy} className="w-full">
          <Icon name="Check" size={14} /> Save account
        </Button>
      </form>
      <div className="space-y-2 border-t border-line/70 pt-3">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={action.busy}
          onClick={forceLogout}
          className="w-full"
        >
          <Icon name="LogOut" size={14} /> Force logout all sessions
        </Button>
        <ImpersonateButton userId={userId} />
      </div>
    </div>
  );
}
