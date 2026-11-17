"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty-state";

export function RouteError({ reset, title }: { reset: () => void; title?: string }) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-panel/60">
      <ErrorState message={title ? `We could not load ${title}. Please try again.` : undefined} onRetry={reset} />
      <div className="flex justify-center pb-6">
        <Link
          href="/dashboard"
          className="text-[0.8rem] font-semibold text-brand-soft hover:underline"
        >
          Return to dashboard
        </Link>
      </div>
    </div>
  );
}

export function RouteResetButton({ reset }: { reset: () => void }) {
  return <Button onClick={reset}>Try again</Button>;
}
