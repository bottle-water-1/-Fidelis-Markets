"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const OPTIONS = [
  { value: "operational", label: "Operational — all systems normal" },
  { value: "degraded", label: "Degraded — partial service impact" },
  { value: "maintenance", label: "Maintenance — read-only window" },
];

export function PlatformStatusForm({
  current,
  canManage,
}: {
  current: string;
  canManage: boolean;
}) {
  const [status, setStatus] = useState(current);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to update status");
        setLoading(false);
        return;
      }
      setMessage("Platform status updated and written to the audit log.");
      router.refresh();
    } catch {
      setError("Network error — please try again");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={save} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-[0.74rem] text-rose">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-teal/30 bg-teal/10 px-3 py-2 text-[0.74rem] text-teal">
          {message}
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          disabled={!canManage}
          className="h-10 flex-1 rounded-xl border border-line bg-ink-2/80 px-3 text-[0.8rem] text-white focus:outline-none disabled:opacity-60"
        >
          {OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Button type="submit" size="md" loading={loading} disabled={!canManage || status === current}>
          <Icon name="Check" size={15} /> Save
        </Button>
      </div>
      <p className="text-[0.68rem] text-muted">
        {canManage
          ? "Changes are audited with actor, IP and before/after values."
          : "Your role has read-only access to platform settings."}
      </p>
    </form>
  );
}
