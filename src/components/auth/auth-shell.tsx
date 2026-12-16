import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  badge,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  badge?: string;
}) {
  return (
    <div className="relative grid min-h-screen overflow-hidden lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="hidden border-r border-line bg-panel/50 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div>
          <Logo size={42} />
        </div>

        <div className="max-w-md">
          <p className="text-sm font-medium text-brand">{badge ?? "Client portal"}</p>
          <h2 className="mt-4 font-display text-4xl font-semibold leading-[1.12] tracking-tight text-fg">
            One account for trading, plans and payouts.
          </h2>
          <p className="mt-4 text-base leading-7 text-muted">
            Orders, deposits and plan payouts post to a double-entry ledger. Withdrawals leave
            available cash only after you verify an emailed code and staff approve the payout.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3">
            {[
              { icon: "ShieldCheck", label: "Role-scoped staff access" },
              { icon: "Receipt", label: "Ledger-backed balances" },
              { icon: "Globe", label: "Multi-asset market access" },
              { icon: "LifeBuoy", label: "Support and contact forms" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-sm text-soft">
                <Icon name={item.icon} size={16} className="text-brand" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-muted">
          © {new Date().getFullYear()} Fidelis Markets Ltd. All rights reserved.
        </div>
      </div>

      {/* Form panel */}
      <div className="flex min-h-screen flex-col justify-center px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex items-start justify-between gap-4">
            <div className="lg:hidden">
              <Logo size={40} />
            </div>
            <ThemeToggle className="ml-auto" />
          </div>
          <h1 className="font-display text-[1.9rem] font-semibold tracking-tight text-fg">
            {title}
          </h1>
          <p className="mt-1.5 text-[0.9rem] text-muted">{subtitle}</p>
          <div className="mt-7">{children}</div>
          <div className="mt-7 text-center text-[0.82rem] text-muted">{footer}</div>
          <div className="mt-8 flex items-center justify-center gap-4 text-[0.7rem] text-muted/70">
            <Link href="/legal/terms" className="hover:text-soft">
              Terms
            </Link>
            <span className="h-3 w-px bg-line-2" />
            <Link href="/legal/privacy" className="hover:text-soft">
              Privacy
            </Link>
            <span className="h-3 w-px bg-line-2" />
            <Link href="/" className="hover:text-soft">
              Back to site
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
