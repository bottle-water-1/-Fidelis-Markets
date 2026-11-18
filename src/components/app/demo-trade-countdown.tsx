"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/** Live countdown for an open demo position; refreshes server data once it expires. */
export function DemoTradeCountdown({ expiresAt, className }: { expiresAt: string; className?: string }) {
  const router = useRouter();
  const [remaining, setRemaining] = useState<number | null>(null);
  const refreshed = useRef(false);

  useEffect(() => {
    const target = new Date(expiresAt).getTime();
    if (!Number.isFinite(target)) return;

    const tick = () => {
      const seconds = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0 && !refreshed.current) {
        refreshed.current = true;
        router.refresh();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, router]);

  if (remaining === null) {
    return <span className={cn("tabular text-[0.72rem] text-muted", className)}>—</span>;
  }

  const minutes = Math.floor(remaining / 60).toString().padStart(2, "0");
  const seconds = (remaining % 60).toString().padStart(2, "0");
  const urgent = remaining <= 30;

  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-1.5 text-[0.72rem] font-semibold",
        urgent ? "text-gold" : "text-brand-soft",
        className,
      )}
      aria-label={`${minutes} minutes ${seconds} seconds remaining`}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", urgent ? "bg-gold" : "bg-brand")} />
      {minutes}:{seconds}
    </span>
  );
}
