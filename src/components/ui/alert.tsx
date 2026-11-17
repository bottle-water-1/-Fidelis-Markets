import { cn } from "@/lib/utils";
import { Icon, type IconName } from "@/components/ui/icon";
import type { ReactNode } from "react";

type Tone = "info" | "success" | "warning" | "danger";

const tones: Record<Tone, { wrap: string; icon: IconName; iconColor: string }> = {
  info: {
    wrap: "border-brand/25 bg-brand/[0.08] text-soft",
    icon: "Sparkles",
    iconColor: "text-brand-soft",
  },
  success: {
    wrap: "border-teal/25 bg-teal/[0.08] text-soft",
    icon: "CheckCircle2",
    iconColor: "text-teal",
  },
  warning: {
    wrap: "border-gold/25 bg-gold/[0.07] text-gold/90",
    icon: "AlertCircle",
    iconColor: "text-gold",
  },
  danger: {
    wrap: "border-rose/25 bg-rose/[0.08] text-rose",
    icon: "AlertCircle",
    iconColor: "text-rose",
  },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  live = false,
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  className?: string;
  live?: boolean;
}) {
  const t = tones[tone];
  return (
    <div
      role={live ? (tone === "danger" ? "alert" : "status") : undefined}
      aria-live={live ? (tone === "danger" ? "assertive" : "polite") : undefined}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-[0.8rem] leading-relaxed",
        t.wrap,
        className,
      )}
    >
      <Icon name={t.icon} size={16} className={cn("mt-0.5 shrink-0", t.iconColor)} />
      <div className="min-w-0">
        {title && <p className="font-semibold text-white">{title}</p>}
        {children && <div className={cn(title && "mt-1")}>{children}</div>}
      </div>
    </div>
  );
}

export function DemoNotice({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border border-gold/25 bg-gold/[0.06] text-gold/90",
        compact ? "px-3 py-2 text-[0.72rem]" : "px-4 py-3 text-[0.78rem]",
        className,
      )}
    >
      <Icon name="FlaskConical" size={compact ? 14 : 16} className="mt-0.5 shrink-0" />
      <span>Demo / Sandbox — no real funds are used. All figures and payouts are illustrative.</span>
    </div>
  );
}
