import type { ReactNode } from "react";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export function PublicPage({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: { label: string; href: string; variant?: "primary" | "outline" | "secondary" }[];
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <SiteNav />
      <main className="relative pt-[112px]">
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute inset-0 grid-bg" />
            <div className="absolute -top-40 left-1/2 h-[460px] w-[820px] -translate-x-1/2 rounded-full bg-brand/15 blur-[140px]" />
            <div className="absolute inset-0 noise" />
          </div>
          <div className="mx-auto max-w-7xl px-5 pb-12 lg:px-8 lg:pb-16">
            <Badge tone="brand">{eyebrow}</Badge>
            <h1 className="mt-4 max-w-3xl font-display text-4xl font-extrabold tracking-tight text-fg sm:text-5xl">
              {title}
            </h1>
            <p className="mt-4 max-w-2xl text-[0.98rem] leading-relaxed text-muted">
              {description}
            </p>
            {actions && actions.length > 0 && (
              <div className="mt-7 flex flex-wrap gap-3">
                {actions.map((action) => (
                  <ButtonLink
                    key={`${action.label}-${action.href}`}
                    href={action.href}
                    variant={action.variant ?? "primary"}
                  >
                    {action.label}
                    <Icon name="ArrowRight" size={15} />
                  </ButtonLink>
                ))}
              </div>
            )}
          </div>
        </section>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

export function PublicSection({
  id,
  eyebrow,
  title,
  description,
  children,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="border-t border-line/70 py-14 lg:py-16">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        {eyebrow && (
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-brand-soft">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-2 font-display text-2xl font-bold text-fg sm:text-3xl">{title}</h2>
        {description && (
          <p className="mt-3 max-w-2xl text-[0.9rem] leading-relaxed text-muted">{description}</p>
        )}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

export function PublicFeatureCard({
  title,
  description,
  icon,
  className,
  children,
}: {
  title: string;
  description: string;
  icon: IconName;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <article
      className={cn(
        "rounded-2xl border border-line bg-panel/50 p-5 transition-colors hover:border-line-2",
        className,
      )}
    >
      <span className="grid h-10 w-10 place-items-center rounded-xl border border-brand/25 bg-brand/10 text-brand-soft">
        <Icon name={icon} size={18} />
      </span>
      <h3 className="mt-4 font-display text-[1.02rem] font-bold text-fg">{title}</h3>
      <p className="mt-2 text-[0.82rem] leading-relaxed text-muted">{description}</p>
      {children}
    </article>
  );
}

export function StatStrip({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="rounded-2xl border border-line bg-panel/40 p-5">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">
            {item.label}
          </p>
          <p className="mt-2 font-display text-xl font-bold text-fg">{item.value}</p>
        </div>
      ))}
    </div>
  );
}
