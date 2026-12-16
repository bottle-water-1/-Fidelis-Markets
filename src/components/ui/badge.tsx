import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Tone = "brand" | "teal" | "rose" | "gold" | "neutral";

const tones: Record<Tone, string> = {
  brand: "bg-brand/12 text-brand-soft ring-brand/25",
  teal: "bg-teal/12 text-teal ring-teal/25",
  rose: "bg-rose/12 text-rose ring-rose/25",
  gold: "bg-gold/12 text-gold ring-gold/25",
  neutral: "bg-white/5 text-soft ring-white/10",
};

export function Badge({
  children,
  tone = "neutral",
  className,
  dot,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1",
        tones[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, Tone> = {
    active: "teal",
    operational: "teal",
    pending: "gold",
    pending_verification: "gold",
    restricted: "rose",
    suspended: "rose",
    closed: "neutral",
    verified: "teal",
    approved: "teal",
    disbursed: "teal",
    cancelled: "neutral",
    rejected: "rose",
  };
  return (
    <Badge tone={map[status] ?? "neutral"} dot>
      {status.replace(/_/g, " ")}
    </Badge>
  );
}
