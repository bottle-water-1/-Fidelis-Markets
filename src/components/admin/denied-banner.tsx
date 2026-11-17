"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";

export function DeniedBanner() {
  const params = useSearchParams();
  if (params.get("denied") !== "1") return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-rose/30 bg-rose/[0.07] px-4 py-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose/15 text-rose">
        <Icon name="Shield" size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.8rem] font-semibold text-white">Access denied</p>
        <p className="text-[0.72rem] text-muted">
          Your role does not include the permission required for that area. Contact a super admin if
          you need additional access.
        </p>
      </div>
      <Link
        href="/admin"
        className="rounded-lg border border-rose/30 px-3 py-1.5 text-[0.74rem] font-semibold text-rose hover:bg-rose/10"
      >
        Back to overview
      </Link>
    </div>
  );
}
