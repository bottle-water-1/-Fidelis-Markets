import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { getSessionStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Staff sign in" };

export default async function AdminLoginPage() {
  const staff = await getSessionStaff();
  if (staff) redirect("/admin");

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      {/* Form side */}
      <div className="relative flex flex-col justify-center px-5 py-12 sm:px-10">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-32 left-1/2 h-[360px] w-[520px] -translate-x-1/2 rounded-full bg-brand/12 blur-[120px]" />
          <div className="absolute inset-0 grid-bg opacity-50" />
        </div>

        <div className="mx-auto w-full max-w-[400px]">
          <Logo size={40} subtitle="Staff portal" />

          <div className="mt-8 flex items-center gap-2">
            <Badge tone="brand" dot>
              Restricted access
            </Badge>
            <Badge tone="neutral">
              <Icon name="Lock" size={11} /> Authorised staff only
            </Badge>
          </div>

          <h1 className="mt-5 font-display text-[1.85rem] font-extrabold tracking-tight text-white">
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

          <div className="mt-7 rounded-xl border border-gold/20 bg-gold/[0.05] px-3.5 py-3 text-[0.72rem] leading-relaxed text-gold/90">
            <span className="font-semibold">Demo staff credentials</span>
            <br />
            admin@fidelismarkets.demo · Admin123!Demo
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
      <div className="relative hidden overflow-hidden border-l border-line bg-ink-2 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 grid-bg" />
          <div className="absolute -right-24 top-16 h-[420px] w-[420px] rounded-full bg-brand/18 blur-[130px]" />
          <div className="absolute -bottom-10 left-0 h-[320px] w-[320px] rounded-full bg-teal/10 blur-[110px]" />
          <div className="absolute inset-0 noise" />
        </div>

        <div className="relative ml-auto">
          <Badge tone="gold" dot>
            Operations console
          </Badge>
        </div>

        <div className="relative max-w-md">
          <h2 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-white">
            Every privileged action,{" "}
            <span className="text-gradient">on the record.</span>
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
              <div
                key={f.title}
                className="flex items-start gap-3 rounded-xl border border-line bg-panel/50 px-3.5 py-3"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand-soft ring-1 ring-brand/20">
                  <Icon name={f.icon} size={15} />
                </span>
                <div>
                  <p className="text-[0.8rem] font-semibold text-white">{f.title}</p>
                  <p className="text-[0.7rem] text-muted">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-[0.72rem] text-muted">
          Fidelis Markets Ltd. · Demo environment — no real funds
        </div>
      </div>
    </div>
  );
}
