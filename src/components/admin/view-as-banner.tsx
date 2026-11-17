"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export function ViewAsBanner({ displayName, email }: { displayName: string; email?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function exit() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/impersonation", { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        setError(data.error ?? "Could not end the view-as session.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-b border-amber-400/40 bg-[linear-gradient(90deg,rgba(245,158,11,0.22),rgba(245,158,11,0.08))]">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-400/20 text-amber-200">
          <Icon name="Eye" size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.82rem] font-bold text-amber-100">
            View-as session active — you are seeing the client app as {displayName}
          </p>
          <p className="text-[0.7rem] text-amber-100/70">
            {email ? `${email} · ` : ""}Every action in this mode is audited against your staff
            account. Exit before performing normal admin work.
          </p>
          {error && <p className="mt-1 text-[0.7rem] font-medium text-rose-200">{error}</p>}
        </div>
        <Button type="button" size="sm" variant="gold" loading={busy} onClick={exit}>
          <Icon name="LogOut" size={14} /> Exit view-as
        </Button>
      </div>
    </div>
  );
}
