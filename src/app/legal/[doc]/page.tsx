import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Badge } from "@/components/ui/badge";
import { BRAND } from "@/lib/brand";

const DOCS: Record<string, { title: string; intro: string; sections: { h: string; p: string }[] }> = {
  terms: {
    title: "Terms of Service",
    intro:
      "These demo terms describe how the Fidelis Markets demonstration environment may be used. They are illustrative and not a binding commercial agreement.",
    sections: [
      {
        h: "1. Demo environment",
        p: "All balances, trades, deposits, withdrawals, plans and payouts shown in this application are simulated. No real money is accepted, held or transferred. No securities, derivatives or digital assets are bought or sold.",
      },
      {
        h: "2. Eligibility",
        p: "Access is provided for evaluation purposes. You are responsible for keeping your credentials secure and for any activity performed under your account.",
      },
      {
        h: "3. Acceptable use",
        p: "Do not attempt to disrupt the service, probe systems you are not authorised to access, or use the platform for unlawful activity. Automated abuse may result in suspension.",
      },
      {
        h: "4. No financial advice",
        p: "Content on the platform is provided for information and demonstration only and does not constitute investment, legal, tax or accounting advice.",
      },
      {
        h: "5. Changes",
        p: "Features and these terms may change as the product evolves. Material changes will be reflected on this page.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    intro:
      "This policy explains what the demo collects and how it is handled. It is written for a demonstration deployment, not a production financial institution.",
    sections: [
      {
        h: "1. What we collect",
        p: "Account details you provide (name, email, country), authentication metadata (session timestamps, IP address, user agent) and actions recorded in the audit log.",
      },
      {
        h: "2. How data is used",
        p: "To operate the demo, maintain security, investigate abuse and demonstrate the audit and compliance workflows described in the product.",
      },
      {
        h: "3. Storage",
        p: "Data is stored in a PostgreSQL database. Passwords are stored as bcrypt hashes and session tokens are stored as SHA-256 hashes, never in plain text.",
      },
      {
        h: "4. Sharing",
        p: "No data is sold. Data is not shared with third parties except where strictly required to run the demo infrastructure.",
      },
      {
        h: "5. Your choices",
        p: "You may request deletion of your demo account by contacting support. Audit records may be retained to preserve the integrity of the demo.",
      },
    ],
  },
  risk: {
    title: "Risk Disclosure",
    intro:
      "Trading and investing involve substantial risk. This page summarises the principal risks referenced throughout the platform.",
    sections: [
      {
        h: "Leverage",
        p: "Leverage magnifies both gains and losses and can result in losses exceeding your initial deposit. Never risk capital you cannot afford to lose.",
      },
      {
        h: "Market risk",
        p: "Prices can move rapidly on news, liquidity conditions and macroeconomic events. Stops are not guaranteed to fill at the requested level.",
      },
      {
        h: "Digital assets",
        p: "Crypto assets are volatile, trade continuously and may be subject to regulatory change. Custody and counterparty risks can be significant.",
      },
      {
        h: "Illustrative figures",
        p: "Plan returns, bot statistics and performance curves shown in this demo are illustrative configuration, not promises or forecasts.",
      },
      {
        h: "No guarantee",
        p: "Past performance is not a reliable indicator of future results. Nothing on this platform guarantees a return of capital or a profit.",
      },
    ],
  },
  cookies: {
    title: "Cookie Policy",
    intro:
      "The demo uses a minimal set of cookies required to keep you signed in and to protect the service.",
    sections: [
      {
        h: "Strictly necessary",
        p: "fm_user and fm_admin are httpOnly session cookies used to authenticate client and staff sessions. They expire after 7 days and 12 hours respectively.",
      },
      {
        h: "No advertising cookies",
        p: "The demo does not use advertising or cross-site tracking cookies.",
      },
      {
        h: "Managing cookies",
        p: "You can clear cookies in your browser at any time; doing so will sign you out of the platform.",
      },
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ doc: string }>;
}): Promise<Metadata> {
  const { doc } = await params;
  return { title: DOCS[doc]?.title ?? "Legal" };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const content = DOCS[doc];

  return (
    <div className="min-h-screen">
      <SiteNav />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-[120px] lg:px-8">
        {content ? (
          <>
            <Badge tone="neutral">Legal</Badge>
            <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-white">
              {content.title}
            </h1>
            <p className="mt-4 text-[0.92rem] leading-relaxed text-muted">{content.intro}</p>
            <div className="mt-10 space-y-7">
              {content.sections.map((s) => (
                <section key={s.h}>
                  <h2 className="font-display text-[1.05rem] font-bold text-white">{s.h}</h2>
                  <p className="mt-2 text-[0.88rem] leading-relaxed text-muted">{s.p}</p>
                </section>
              ))}
            </div>
            <div className="mt-10 rounded-xl border border-gold/20 bg-gold/[0.05] px-4 py-3 text-[0.76rem] leading-relaxed text-gold/90">
              {BRAND.demoNotice}
            </div>
          </>
        ) : (
          <div className="py-20 text-center">
            <h1 className="font-display text-3xl font-extrabold text-white">Document not found</h1>
            <p className="mt-2 text-sm text-muted">
              The legal document you requested is not available.
            </p>
            <Link href="/" className="mt-6 inline-block text-sm font-semibold text-brand-soft">
              Back to home
            </Link>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
