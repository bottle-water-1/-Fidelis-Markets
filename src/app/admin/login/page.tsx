import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { getSessionStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Staff sign in" };

export default async function AdminLoginPage() {
  const staff = await getSessionStaff();
  if (staff) redirect("/admin");

  return (
    <div className="relative grid min-h-screen overflow-hidden lg:grid-cols-[1fr_1.1fr]">
      {/* Form side */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-[400px]">
          <div className="flex items-start justify-between gap-4">
            <Logo size={40} subtitle="Staff portal" />
            <ThemeToggle />
          </div>

          <div className="mt-8 flex items-center gap-2">
            <Badge tone="brand" dot>
              Restricted access
            </Badge>
            <Badge tone="neutral">
              <Icon name="Lock" size={11} /> Authorised staff only
            </Badge>
          </div>

          <h1 className="mt-5 font-display text-[1.85rem] font-extrabold tracking-tight text-fg">
            Back office sign in
          </h1>
          <p className="mt-1.5 text-[0.88rem] text-muted">
            Use your staff credentials. Two-factor authentication is required when enabled on your
            account.
          </p>

          <div className="mt-7">
            <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-panel/40" />}>
              <AdminLoginForm />
            </Suspense>
          </div>

          <div className="mt-8 flex items-center justify-center gap-4 text-[0.7rem] text-muted/70">
            <Link href="/" className="hover:text-soft">
              Back to site
            </Link>
            <span className="h-3 w-px bg-line-2" />
            <Link href="/login" className="hover:text-soft">
              Client sign in
            </Link>
          </div>
        </div>
      </div>

      {/* Brand side */}
      <div className="hidden border-l border-line bg-panel/50 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="ml-auto">
          <Badge tone="gold" dot>
            Operations console
          </Badge>
        </div>

        <div className="max-w-md">
          <h2 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-fg">
            Every privileged action is written down.
          </h2>
          <p className="mt-4 text-[0.95rem] leading-relaxed text-muted">
            Role-based access, separate 12-hour sessions, mandatory two-factor authentication and an
            immutable audit trail for sensitive operations.
          </p>

          <div className="mt-8 grid gap-2.5">
            {[
              { icon: "ShieldCheck", title: "Role-based permissions", desc: "Seven staff roles with least-privilege defaults" },
              { icon: "ScrollText", title: "Immutable audit log", desc: "Actor, target, IP and before/after snapshots" },
              { icon: "Receipt", title: "Double-entry ledger", desc: "Balances reconcile to zero across the platform" },
            ].map((f) => (
              <div key={f.title} className="flex items-start gap-3 border-t border-line pt-3">
                <Icon name={f.icon} size={16} className="mt-0.5 shrink-0 text-brand" />
                <div>
                  <p className="text-sm font-semibold text-fg">{f.title}</p>
                  <p className="mt-0.5 text-xs text-muted">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-[0.72rem] text-muted">
          Fidelis Markets Ltd. · Staff back office
        </div>
      </div>
    </div>
  );
}
