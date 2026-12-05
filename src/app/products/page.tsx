import type { Metadata } from "next";
import {
  PublicFeatureCard,
  PublicPage,
  PublicSection,
} from "@/components/marketing/public-page";
import { Icon, type IconName } from "@/components/ui/icon";

export const metadata: Metadata = {
  title: "Products & Markets",
  description: "Explore the asset groups and account tools available in the Fidelis Markets workspace.",
};

const markets: { name: string; description: string; detail: string; icon: IconName }[] = [
  {
    name: "Cryptocurrency",
    description: "Major digital assets with configurable instruments and consistent quote handling.",
    detail: "Bitcoin, Ethereum and other supported pairs",
    icon: "Bitcoin",
  },
  {
    name: "Stocks",
    description: "Equity instruments organized with the same review and history views as other markets.",
    detail: "US listings and global equities",
    icon: "CandlestickChart",
  },
  {
    name: "Forex",
    description: "Currency pairs presented with live quotes and position tracking in one place.",
    detail: "Majors, minors and cross pairs",
    icon: "Globe",
  },
  {
    name: "Commodities",
    description: "Metal and energy instruments alongside the rest of your account activity.",
    detail: "Gold, silver and energy products",
    icon: "Coins",
  },
  {
    name: "Bonds",
    description: "Fixed-income instruments with clear catalogue details and request workflows.",
    detail: "Sovereign and corporate references",
    icon: "Landmark",
  },
  {
    name: "Investment plans",
    description: "Configurable plan terms with subscription records and payout history.",
    detail: "Multiple categories and durations",
    icon: "Layers",
  },
];

export default function ProductsPage() {
  return (
    <PublicPage
      eyebrow="Products"
      title="Markets and tools in one connected workspace"
      description="Move between instruments, funding, plans and account history without losing the context of what you are reviewing."
      actions={[
        { label: "Open an account", href: "/register" },
        { label: "View plans", href: "/plans", variant: "outline" },
      ]}
    >
      <PublicSection
        eyebrow="Market coverage"
        title="Choose the instruments that fit your focus"
        description="Each group uses the same account balance, position views and activity history for a consistent experience."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {markets.map((market) => (
            <PublicFeatureCard
              key={market.name}
              title={market.name}
              description={market.description}
              icon={market.icon}
            >
              <p className="mt-3 flex items-center gap-2 border-t border-line/70 pt-3 text-[0.72rem] text-soft">
                <Icon name="Check" size={13} />
                {market.detail}
              </p>
            </PublicFeatureCard>
          ))}
        </div>
      </PublicSection>
    </PublicPage>
  );
}
