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
        "relative min-w-0 max-w-full rounded-xl border border-line bg-panel transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-2 motion-reduce:transition-none motion-reduce:hover:transform-none",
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
    <div className={cn("flex min-w-0 items-start justify-between gap-4 px-5 py-4", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-soft ring-1 ring-brand/20">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="break-words font-display text-[0.98rem] font-bold tracking-tight text-fg">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 break-words text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("min-w-0 px-5 pb-5", className)}>{children}</div>;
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
          : "text-fg";
  return (
    <div className="group relative overflow-hidden rounded-xl border border-line bg-panel p-4 transition-colors hover:border-line-2">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-sm text-muted">{label}</p>
        {icon && <span className="shrink-0 text-muted/80">{icon}</span>}
      </div>
      <p className={cn("mt-2 break-words font-display text-[1.3rem] font-semibold tabular sm:text-[1.45rem]", toneClass)}>
        {value}
      </p>
      {sub && <p className="mt-1 break-words text-[0.7rem] text-muted">{sub}</p>}
    </div>
  );
}
