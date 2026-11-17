import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DemoNotice } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { APP_NAV } from "@/lib/brand";

const ALL_ITEMS = APP_NAV.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

const GROUP_DESCRIPTIONS: Record<string, string> = {
  Overview: "Your account summary, ledger activity and alerts in one place.",
  "Portfolio & Investments": "Review plan subscriptions, locked principal and simulated performance.",
  "Trading & Markets": "Explore demo instruments, place simulated trades and review outcomes.",
  "Wallet & Funds": "Create demo funding requests, move virtual cash and connect a sample wallet.",
  "Credit & Financing": "Submit demo credit applications and track their review status.",
  Account: "Manage your profile, verification and account history.",
  "Growth & Support": "Invite friends, track demo rewards and contact the support desk.",
};

const QUICK_LINKS = [
  { label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
  { label: "Demo trading", href: "/trade/demo", icon: "FlaskConical" },
  { label: "Investment plans", href: "/investments", icon: "Layers" },
  { label: "Transactions", href: "/transactions", icon: "Receipt" },
  { label: "Profile", href: "/profile", icon: "UserCog" },
  { label: "Support center", href: "/support", icon: "LifeBuoy" },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string[] }>;
}): Promise<Metadata> {
  const { section } = await params;
  const path = `/${section.join("/")}`;
  const item = ALL_ITEMS.find((entry) => entry.href === path);
  return { title: item?.label ?? "Not found" };
}

export default async function SectionPage({
  params,
}: {
  params: Promise<{ section: string[] }>;
}) {
  const { section } = await params;
  const path = `/${section.join("/")}`;
  const item = ALL_ITEMS.find((entry) => entry.href === path);

  if (!item) notFound();

  const description =
    GROUP_DESCRIPTIONS[item.group] ??
    "A workspace area in your Fidelis Markets demo account.";

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-3xl border border-line bg-[linear-gradient(150deg,rgba(20,32,52,0.85),rgba(7,11,20,0.95))] p-6 sm:p-9">
        <div className="pointer-events-none absolute inset-0 grid-bg opacity-60" />
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand/20 blur-[90px]" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand/12 text-brand-soft ring-1 ring-brand/25">
              <Icon name={item.icon} size={22} />
            </span>
            <div>
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted">
                {item.group}
              </p>
              <h1 className="font-display text-[1.6rem] font-extrabold tracking-tight text-white sm:text-[1.9rem]">
                {item.label}
              </h1>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Badge tone="brand" dot>Demo workspace</Badge>
            <Badge tone="neutral">Virtual funds only</Badge>
          </div>
          <p className="mt-4 max-w-2xl text-[0.92rem] leading-relaxed text-soft">{description}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink href="/dashboard" variant="secondary">
              <Icon name="LayoutDashboard" size={16} /> Back to dashboard
            </ButtonLink>
            <ButtonLink href="/trade/markets" variant="outline">
              <Icon name="CandlestickChart" size={16} /> Browse markets
            </ButtonLink>
          </div>
        </div>
      </div>

      <DemoNotice />

      <Card>
        <CardHeader title="Explore your workspace" subtitle="Jump to a live demo area" />
        <CardBody className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group flex items-center gap-3 rounded-xl border border-line bg-ink-2/40 px-3.5 py-3 text-[0.8rem] font-semibold text-soft transition-colors hover:border-brand/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand/10 text-brand-soft">
                <Icon name={link.icon} size={15} />
              </span>
              {link.label}
              <Icon name="ArrowRight" size={13} className="ml-auto text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
