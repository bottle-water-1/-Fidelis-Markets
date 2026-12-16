import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { cn, titleCase } from "@/lib/utils";
import type { ReactNode } from "react";

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
  badges,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  badges?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {eyebrow && <Badge tone="brand">{eyebrow}</Badge>}
          {badges}
        </div>
        <h1 className="mt-3 break-words font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
          {title}
        </h1>
        {description && <p className="mt-1 max-w-3xl break-words text-[0.85rem] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function AdminSection({
  title,
  subtitle,
  icon,
  action,
  children,
  bodyClassName,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} subtitle={subtitle} icon={icon} action={action} />
      <CardBody className={bodyClassName}>{children}</CardBody>
    </Card>
  );
}

export function AdminEmpty({
  icon = "Search",
  title,
  description,
}: {
  icon?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="px-5 py-14 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-line bg-ink-2/70 text-muted">
        <Icon name={icon} size={20} />
      </div>
      <p className="mt-3 text-[0.9rem] font-semibold text-fg">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-[0.78rem] text-muted">{description}</p>}
    </div>
  );
}

export function AdminFilterTabs({
  items,
  active,
  basePath,
  extraParams,
}: {
  items: Array<{ value: string; label: string }>;
  active: string;
  basePath: string;
  extraParams?: Record<string, string | undefined>;
}) {
  function href(value: string) {
    const params = new URLSearchParams();
    if (value !== "all") params.set("status", value);
    for (const [key, val] of Object.entries(extraParams ?? {})) {
      if (val) params.set(key, val);
    }
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line/70 p-3">
      {items.map((item) => (
        <Link
          key={item.value}
          href={href(item.value)}
          aria-current={active === item.value ? "page" : undefined}
          className={cn(
            "rounded-lg px-2.5 py-1.5 text-[0.7rem] font-medium transition-colors",
            active === item.value
              ? "bg-brand/15 text-brand-soft ring-1 ring-brand/25"
              : "text-muted hover:bg-white/5 hover:text-soft",
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

export function AdminPagination({
  page,
  pages,
  total,
  href,
}: {
  page: number;
  pages: number;
  total: number;
  href: (page: number) => string;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 px-5 py-3">
      <p className="text-[0.72rem] text-muted">
        Page {page} of {pages} · {total.toLocaleString()} results
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link
            href={href(page - 1)}
            className="rounded-lg border border-line px-3 py-1.5 text-[0.74rem] font-medium text-soft hover:border-line-2 hover:text-fg"
          >
            Previous
          </Link>
        ) : (
          <span className="cursor-not-allowed rounded-lg border border-line/50 px-3 py-1.5 text-[0.74rem] text-muted/50">
            Previous
          </span>
        )}
        {page < pages ? (
          <Link
            href={href(page + 1)}
            className="rounded-lg border border-line px-3 py-1.5 text-[0.74rem] font-medium text-soft hover:border-line-2 hover:text-fg"
          >
            Next
          </Link>
        ) : (
          <span className="cursor-not-allowed rounded-lg border border-line/50 px-3 py-1.5 text-[0.74rem] text-muted/50">
            Next
          </span>
        )}
      </div>
    </div>
  );
}

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
      <span className="shrink-0 text-[0.74rem] text-muted">{label}</span>
      <span className="min-w-0 break-all text-right text-[0.76rem] font-medium text-fg">{value}</span>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone = /approved|active|operational|verified|resolved|paid|disbursed|settled/.test(status)
    ? ("teal" as const)
    : /rejected|suspended|closed|failed|expired|imbalance|cancelled/.test(status)
      ? ("rose" as const)
      : /pending|awaiting|review|in_review|submitted|open/.test(status)
        ? ("gold" as const)
        : ("neutral" as const);
  return <Badge tone={tone} dot>{titleCase(status)}</Badge>;
}

export function AdminSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading back office data">
      <div className="h-8 w-64 animate-pulse rounded-lg bg-panel-2" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-[104px] animate-pulse rounded-2xl border border-line bg-panel/60" />
        ))}
      </div>
      <div className="space-y-2 rounded-2xl border border-line bg-panel/60 p-5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 animate-pulse rounded-lg bg-ink-2/70" />
        ))}
      </div>
    </div>
  );
}

export function AdminErrorState({ message }: { message?: string }) {
  return (
    <div className="rounded-2xl border border-rose/25 bg-rose/[0.05] p-6 text-center">
      <Icon name="AlertCircle" size={24} className="mx-auto text-rose" />
      <p className="mt-3 text-[0.9rem] font-semibold text-fg">Could not load this view</p>
      <p className="mt-1 text-[0.78rem] text-muted">
        {message ?? "The data could not be loaded. Retry or return to the overview."}
      </p>
    </div>
  );
}
