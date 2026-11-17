import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function Card({
  className,
  children,
  ...props
}: ComponentProps<"div"> & { children: ReactNode }) {
  return (
    <div
      className={cn(
        "relative rounded-2xl border border-line bg-panel/80 panel-glow",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 py-4", className)}>
      <div className="flex items-start gap-3">
        {icon && (
          <span className="mt-0.5 grid h-9 w-9 place-items-center rounded-xl bg-brand/10 text-brand-soft ring-1 ring-brand/20">
            {icon}
          </span>
        )}
        <div>
          <h3 className="font-display text-[0.98rem] font-bold tracking-tight text-white">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("px-5 pb-5", className)}>{children}</div>;
}

export function Stat({
  label,
  value,
  sub,
  icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "up" | "down" | "gold";
}) {
  const toneClass =
    tone === "up"
      ? "text-teal"
      : tone === "down"
        ? "text-rose"
        : tone === "gold"
          ? "text-gold"
          : "text-white";
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-panel/70 p-4 transition-colors hover:border-line-2">
      <div className="absolute inset-x-0 top-0 h-px divider-gradient" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.7rem] font-medium uppercase tracking-[0.14em] text-muted">{label}</p>
        {icon && <span className="text-muted/80">{icon}</span>}
      </div>
      <p className={cn("mt-2 font-display text-[1.45rem] font-extrabold tabular", toneClass)}>
        {value}
      </p>
      {sub && <p className="mt-1 text-[0.7rem] text-muted">{sub}</p>}
    </div>
  );
}
