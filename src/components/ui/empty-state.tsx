import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function EmptyState({
  icon = "Inbox",
  title,
  description,
  action,
  className,
}: {
  icon?: IconName | string;
  title: string;
  description?: string;
  action?: { label: string; href: string };
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-5 py-12 text-center", className)}>
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-ink-2/70 text-muted">
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-4 text-[0.92rem] font-semibold text-white">{title}</p>
      {description && <p className="mx-auto mt-1.5 max-w-sm text-[0.8rem] leading-relaxed text-muted">{description}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-xl border border-brand/30 bg-brand/10 px-4 text-[0.78rem] font-semibold text-brand-soft transition-colors hover:bg-brand/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
        >
          {action.label}
          <Icon name="ArrowRight" size={14} />
        </Link>
      )}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-rose/25 bg-rose/10 text-rose">
        <Icon name="AlertCircle" size={22} />
      </span>
      <p className="mt-4 text-[0.92rem] font-semibold text-white">Something went wrong</p>
      <p className="mx-auto mt-1.5 max-w-sm text-[0.8rem] leading-relaxed text-muted">
        {message ?? "We could not load this information. Please try again in a moment."}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-xl border border-line-2 bg-panel px-4 text-[0.78rem] font-semibold text-white transition-colors hover:bg-panel-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
        >
          <Icon name="RotateCcw" size={14} /> Try again
        </button>
      )}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-brand-soft">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-1.5 font-display text-[1.35rem] font-extrabold tracking-tight text-white sm:text-[1.6rem]">
          {title}
        </h2>
        {description && <p className="mt-1.5 max-w-2xl text-[0.84rem] leading-relaxed text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
