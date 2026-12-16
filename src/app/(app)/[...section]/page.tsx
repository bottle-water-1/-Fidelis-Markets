import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { APP_NAV } from "@/lib/brand";

const ALL_ITEMS = APP_NAV.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

const GROUP_DESCRIPTIONS: Record<string, string> = {
  Overview: "Your account summary, ledger activity and alerts in one place.",
  "Portfolio & Investments": "Review plan subscriptions, locked principal and performance.",
  "Trading & Markets": "Explore instruments, place trades and review outcomes.",
  "Wallet & Funds": "Create funding requests, move cash and manage payout details.",
  "Credit & Financing": "Submit credit applications and track their review status.",
  Account: "Manage your profile, verification and account history.",
  "Growth & Support": "Invite friends, track rewards and contact the support desk.",
};

const QUICK_LINKS = [
  { label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
  { label: "Trading desk", href: "/trade/demo", icon: "FlaskConical" },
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
    "A workspace area in your Fidelis Markets account.";

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-panel p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Icon name={item.icon} size={20} className="text-brand" />
          <p className="text-sm text-muted">{item.group}</p>
        </div>
        <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          {item.label}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{description}</p>
        <div className="mt-6">
          <ButtonLink href="/dashboard">
            <Icon name="LayoutDashboard" size={16} /> Back to dashboard
          </ButtonLink>
        </div>
      </div>

      <Card>
        <CardHeader title="Explore your workspace" subtitle="Jump to a workspace area" />
        <CardBody className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group flex items-center gap-3 rounded-lg border border-line bg-ink-2/40 px-3.5 py-3 text-sm font-medium text-soft transition-colors hover:border-line-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
            >
              <Icon name={link.icon} size={16} className="text-muted" />
              {link.label}
              <Icon name="ArrowRight" size={14} className="ml-auto text-muted" />
            </Link>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
