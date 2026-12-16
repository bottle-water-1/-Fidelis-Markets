"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function CopyStopButton({ subscriptionId }: { subscriptionId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function stop() {
    setMsg(null);
    setErr(null);
    start(async () => {
      const res = await fetch("/api/copy/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(json.error || "Could not stop copying.");
        return;
      }
      setMsg("Stopped. Allocation returned to your balance.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-1 text-right">
      {err && <p className="text-[0.68rem] text-rose">{err}</p>}
      {msg && <p className="text-[0.68rem] text-teal">{msg}</p>}
      <Button type="button" size="sm" variant="secondary" onClick={stop} loading={pending}>
        Stop copying
      </Button>
    </div>
  );
}
