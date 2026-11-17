"use client";

import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-2xl border border-rose/25 bg-rose/[0.05] p-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose/10 text-rose">
        <Icon name="AlertCircle" size={22} />
      </span>
      <h1 className="mt-4 font-display text-[1.25rem] font-bold text-white">
        This view could not be loaded
      </h1>
      <p className="mx-auto mt-1 max-w-lg text-[0.8rem] text-muted">
        {error.message ||
          "An unexpected error occurred while loading back office data. Retrying is safe."}
      </p>
      {error.digest && (
        <p className="mt-2 text-[0.66rem] text-muted/70">Reference: {error.digest}</p>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-[0.8rem] font-semibold text-white hover:brightness-110"
        >
          <Icon name="RotateCcw" size={15} /> Try again
        </button>
        <ButtonLink href="/admin" variant="secondary" size="md">
          Back to overview
        </ButtonLink>
      </div>
    </div>
  );
}
