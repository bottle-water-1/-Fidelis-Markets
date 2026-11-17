import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Tone = "brand" | "teal" | "rose" | "gold" | "neutral" | "violet";

const tones: Record<Tone, string> = {
  brand: "bg-brand/12 text-brand-soft ring-brand/25",
  teal: "bg-teal/12 text-teal ring-teal/25",
  rose: "bg-rose/12 text-rose ring-rose/25",
  gold: "bg-gold/12 text-gold ring-gold/25",
  violet: "bg-violet-500/12 text-violet-300 ring-violet-500/25",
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] ring-1",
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
    rejected: "rose",
  };
  return (
    <Badge tone={map[status] ?? "neutral"} dot>
      {status.replace(/_/g, " ")}
    </Badge>
  );
}
