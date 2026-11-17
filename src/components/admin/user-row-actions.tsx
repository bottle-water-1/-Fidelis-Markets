"use client";

import { useState } from "react";
import { UserActions } from "@/components/admin/user-actions";
import { Icon } from "@/components/ui/icon";

export function UserRowActions({
  userId,
  userEmail,
  status,
  canWrite,
}: {
  userId: string;
  userEmail: string;
  status: string;
  canWrite: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex justify-end">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[0.7rem] font-medium text-soft hover:border-brand/40 hover:text-white"
      >
        <Icon name="Settings" size={13} /> Actions
      </button>
      {open && (
        <div className="absolute right-4 z-20 mt-9 w-[290px] rounded-xl border border-line bg-panel p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <p className="truncate text-[0.74rem] font-semibold text-white">{userEmail}</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close actions"
              className="rounded-md p-1 text-muted hover:text-white"
            >
              <Icon name="X" size={13} />
            </button>
          </div>
          <UserActions
            userId={userId}
            userEmail={userEmail}
            status={status}
            notes=""
            canWrite={canWrite}
            compact
          />
        </div>
      )}
    </div>
  );
}
