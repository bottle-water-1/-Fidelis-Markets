import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { BRAND } from "@/lib/brand";

const columns = [
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Plans", href: "/plans" },
      { label: "Register", href: "/register" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Markets",
    links: [
      { label: "Cryptocurrency", href: "/products" },
      { label: "Stocks", href: "/products" },
      { label: "Forex", href: "/products" },
      { label: "Commodities", href: "/products" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms of Service", href: "/legal/terms" },
      { label: "Privacy Policy", href: "/legal/privacy" },
      { label: "Trading Reference", href: "/legal/risk" },
      { label: "Cookie Policy", href: "/legal/cookies" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Help Center", href: "/faq" },
      { label: "Contact", href: "/contact" },
      { label: "Security", href: "/about#security" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-panel/40">
      <div className="mx-auto max-w-6xl px-6 py-14 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <Logo size={36} />
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted">
              A trading and investment workspace. Market prices are generated for the platform
              and no figure here is a promise of return.
            </p>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <h2 className="text-sm font-semibold text-fg">{column.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted transition-colors hover:text-fg"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {BRAND.legalName}. All rights reserved.
          </p>
          <p>{BRAND.supportEmail}</p>
        </div>
      </div>
    </footer>
  );
}
