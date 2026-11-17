import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";
import { BRAND } from "@/lib/brand";

const columns = [
  {
    title: "Company",
    links: [
      { label: "About", href: "/#why" },
      { label: "Careers", href: "/#why" },
      { label: "Plans", href: "/#plans" },
      { label: "Register", href: "/register" },
    ],
  },
  {
    title: "Markets",
    links: [
      { label: "Cryptocurrency", href: "/#products" },
      { label: "Stocks", href: "/#products" },
      { label: "Forex", href: "/#products" },
      { label: "Commodities", href: "/#products" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms of Service", href: "/legal/terms" },
      { label: "Privacy Policy", href: "/legal/privacy" },
      { label: "Risk Disclosure", href: "/legal/risk" },
      { label: "Cookie Policy", href: "/legal/cookies" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Help Center", href: "/#faq" },
      { label: "Contact", href: `mailto:${BRAND.supportEmail}` },
      { label: "Security", href: "/#security" },
      { label: "Status", href: "/#security" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="relative border-t border-line bg-ink-2/60">
      <div className="mx-auto max-w-7xl px-5 py-14 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <Logo size={40} />
            <p className="mt-4 max-w-xs text-[0.85rem] leading-relaxed text-muted">
              A multi-asset trading and investment platform built around transparency, security
              and disciplined execution.
            </p>
            <div className="mt-5 flex items-center gap-2">
              {["ShieldCheck", "Globe", "Zap"].map((n) => (
                <span
                  key={n}
                  className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-panel/60 text-muted"
                >
                  <Icon name={n} size={16} />
                </span>
              ))}
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-soft">
                {col.title}
              </h4>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      className="text-[0.83rem] text-muted transition-colors hover:text-white"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 rounded-xl border border-gold/20 bg-gold/[0.05] px-4 py-3 text-[0.74rem] leading-relaxed text-gold/90">
          <span className="font-semibold">Risk warning:</span> Trading leveraged products carries a
          high level of risk and may not be suitable for all investors. You could lose more than
          your initial investment. Past performance is not a reliable indicator of future results.
          This is a demo environment — no real funds are held or traded.
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[0.76rem] text-muted sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {BRAND.legalName} All rights reserved.
          </p>
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-teal animate-pulse-ring" />
            All systems operational · Demo environment
          </p>
        </div>
      </div>
    </footer>
  );
}
