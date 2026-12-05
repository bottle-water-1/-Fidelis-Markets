import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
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
      <div className="relative hidden overflow-hidden border-r border-line bg-ink-2 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 grid-bg" />
          <div className="absolute -left-24 top-10 h-[420px] w-[420px] rounded-full bg-brand/20 blur-[120px]" />
          <div className="absolute bottom-0 right-0 h-[320px] w-[320px] rounded-full bg-teal/10 blur-[100px]" />
          <div className="absolute inset-0 noise" />
        </div>

        <div className="relative">
          <Logo size={42} />
        </div>

        <div className="relative max-w-md">
          <Badge tone="brand" dot>
            {badge ?? "Secure client portal"}
          </Badge>
          <h2 className="mt-5 font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-fg">
            Discipline, transparency and{" "}
            <span className="text-gradient">execution you can trust.</span>
          </h2>
          <p className="mt-4 text-[0.95rem] leading-relaxed text-muted">
            A unified workspace for crypto, equities, FX and commodities — with a ledger-first
            architecture and human support around the clock.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3">
            {[
              { icon: "ShieldCheck", label: "Encrypted & audited" },
              { icon: "Zap", label: "Fast execution" },
              { icon: "Globe", label: "120+ instruments" },
              { icon: "LifeBuoy", label: "24/7 support" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2.5 rounded-xl border border-line bg-panel/50 px-3 py-2.5"
              >
                <Icon name={item.icon} size={15} className="text-brand-soft" />
                <span className="text-[0.74rem] font-medium text-soft">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-[0.72rem] text-muted">
          © {new Date().getFullYear()} Fidelis Markets Ltd. All rights reserved.
        </div>
      </div>

      {/* Form panel */}
      <div className="relative flex min-h-screen flex-col justify-center px-5 py-12 sm:px-10">
        <div className="pointer-events-none absolute inset-0 -z-10 lg:hidden">
          <div className="absolute -top-32 left-1/2 h-[360px] w-[520px] -translate-x-1/2 rounded-full bg-brand/15 blur-[120px]" />
          <div className="absolute inset-0 grid-bg opacity-60" />
        </div>

        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex items-start justify-between gap-4">
            <div className="lg:hidden">
              <Logo size={40} />
            </div>
            <ThemeToggle className="ml-auto" />
          </div>
          <h1 className="font-display text-[1.9rem] font-extrabold tracking-tight text-fg">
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
