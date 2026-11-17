"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-5 py-16">
      <div className="w-full max-w-lg">
        <Logo size={40} />
        <div className="mt-8 rounded-2xl border border-line bg-panel/70 p-6">
          <h1 className="font-display text-2xl font-extrabold text-white">
            We couldn’t load this page
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Something went wrong while preparing your view. Your demo account and balances are
            unaffected.
          </p>
          <div className="mt-5">
            <Alert tone="warning" title="What you can do">
              Try again, return to your dashboard, or contact support if the problem continues.
            </Alert>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={reset}>Try again</Button>
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center rounded-xl border border-line-2 px-5 text-sm font-semibold text-white transition-colors hover:bg-panel-2"
            >
              Go to dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
