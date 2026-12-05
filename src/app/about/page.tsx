import type { Metadata } from "next";
import {
  PublicFeatureCard,
  PublicPage,
  PublicSection,
  StatStrip,
} from "@/components/marketing/public-page";

export const metadata: Metadata = {
  title: "About Fidelis Markets",
  description: "Learn how the Fidelis Markets workspace is organized and what guides its design.",
};

const principles = [
  {
    title: "Clarity first",
    description:
      "Balances, positions, requests and history each have a dedicated view so you can see what changed and why.",
    icon: "Eye" as const,
  },
  {
    title: "Account isolation",
    description:
      "Client and staff access are separated, with permissions scoped to the work each role needs to perform.",
    icon: "ShieldCheck" as const,
  },
  {
    title: "Reconciled by design",
    description:
      "Balance movements are recorded as paired ledger postings, keeping a traceable record for every change.",
    icon: "Receipt" as const,
  },
  {
    title: "Responsive support",
    description:
      "Tickets keep the full conversation together so requests can be reviewed and answered in context.",
    icon: "LifeBuoy" as const,
  },
];

export default function AboutPage() {
  return (
    <PublicPage
      eyebrow="About the platform"
      title="A clearer way to organize your market activity"
      description="Fidelis Markets brings trading, investments, funding and account controls into one workspace designed around visibility and deliberate action."
      actions={[
        { label: "Open an account", href: "/register" },
        { label: "Explore products", href: "/products", variant: "outline" },
      ]}
    >
      <PublicSection
        eyebrow="Our approach"
        title="Built around visibility, not guesswork"
        description="Every workflow exposes the information needed to review an action before it is submitted and to trace it afterwards."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {principles.map((item) => (
            <PublicFeatureCard
              key={item.title}
              title={item.title}
              description={item.description}
              icon={item.icon}
            />
          ))}
        </div>
      </PublicSection>

      <PublicSection id="security" title="How the workspace is structured">
        <StatStrip
          items={[
            { label: "Access", value: "Role-based" },
            { label: "Records", value: "Double-entry" },
            { label: "History", value: "Auditable" },
          ]}
        />
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <PublicFeatureCard
            title="Separate surfaces"
            description="Client tools and staff operations live in distinct areas with their own authentication and permissions."
            icon="Layers"
          />
          <PublicFeatureCard
            title="Traceable changes"
            description="Sensitive actions carry actor, time and context, making reviews straightforward and consistent."
            icon="History"
          />
        </div>
      </PublicSection>
    </PublicPage>
  );
}
