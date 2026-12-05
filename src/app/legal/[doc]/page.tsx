import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Badge } from "@/components/ui/badge";

const DOCS: Record<string, { title: string; intro: string; sections: { h: string; p: string }[] }> = {
  terms: {
    title: "Terms of Service",
    intro:
      "These terms explain how the Fidelis Markets platform may be used. Please read them before accessing the service.",
    sections: [
      {
        h: "1. Use of the platform",
        p: "Access is provided so you can evaluate the platform and its workflows. You are responsible for keeping your credentials secure and for any activity performed under your account.",
      },
      {
        h: "2. Eligibility",
        p: "You must be able to enter into a binding agreement in your jurisdiction. You are responsible for keeping your credentials secure and for any activity performed under your account.",
      },
      {
        h: "3. Acceptable use",
        p: "Do not attempt to disrupt the service, probe systems you are not authorised to access, or use the platform for unlawful activity. Automated abuse may result in suspension.",
      },
      {
        h: "4. Platform information",
        p: "Platform content describes the available workflows, settings and instrument catalogue.",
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
      "This policy explains what information the platform collects and how it is handled.",
    sections: [
      {
        h: "1. What we collect",
        p: "Account details you provide (name, email, country), authentication metadata (session timestamps, IP address, user agent) and actions recorded in the audit log.",
      },
      {
        h: "2. How information is used",
        p: "To operate the platform, maintain security, investigate abuse and support the workflows described in the product.",
      },
      {
        h: "3. Storage",
        p: "Data is stored in a PostgreSQL database. Passwords are stored as bcrypt hashes and session tokens are stored as SHA-256 hashes, never in plain text.",
      },
      {
        h: "4. Sharing",
        p: "Information is not sold. Information is shared only where required to operate the service or where you authorise it.",
      },
      {
        h: "5. Your choices",
        p: "You may request deletion of your account by contacting support. Audit records may be retained to preserve the integrity of the service.",
      },
    ],
  },
  risk: {
    title: "Trading Reference",
    intro:
      "This page explains common terms used across the trading workspace.",
    sections: [
      {
        h: "Leverage",
        p: "Leverage controls the notional size of a position relative to the amount allocated in the worksheet.",
      },
      {
        h: "Price movement",
        p: "Quotes can change between review, submission and settlement as market conditions update.",
      },
      {
        h: "Digital assets",
        p: "Digital assets use different networks, address formats and confirmation times.",
      },
    ],
  },
  cookies: {
    title: "Cookie Policy",
    intro:
      "The platform uses a minimal set of cookies required to keep you signed in and to protect the service.",
    sections: [
      {
        h: "Strictly necessary",
        p: "fm_user and fm_admin are httpOnly session cookies used to authenticate client and staff sessions. They expire after 7 days and 12 hours respectively.",
      },
      {
        h: "No advertising cookies",
        p: "The platform does not use advertising or cross-site tracking cookies.",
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
            <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-fg">
              {content.title}
            </h1>
            <p className="mt-4 text-[0.92rem] leading-relaxed text-muted">{content.intro}</p>
            <div className="mt-10 space-y-7">
              {content.sections.map((s) => (
                <section key={s.h}>
                  <h2 className="font-display text-[1.05rem] font-bold text-fg">{s.h}</h2>
                  <p className="mt-2 text-[0.88rem] leading-relaxed text-muted">{s.p}</p>
                </section>
              ))}
            </div>
          </>
        ) : (
          <div className="py-20 text-center">
            <h1 className="font-display text-3xl font-extrabold text-fg">Document not found</h1>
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
