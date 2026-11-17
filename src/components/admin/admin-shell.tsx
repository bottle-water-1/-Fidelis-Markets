"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Logo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { DeniedBanner } from "@/components/admin/denied-banner";
import { ViewAsBanner } from "@/components/admin/view-as-banner";
import { ADMIN_NAV, BRAND } from "@/lib/brand";
import { can, ROLE_LABELS, type Permission } from "@/lib/rbac";
import { cn, initials } from "@/lib/utils";
import { useDismissableMenu } from "@/lib/use-dismissable-menu";
import type { SessionStaff } from "@/lib/auth/session";

export type ViewAsInfo = { displayName: string; email: string } | null;

const NAV_PERMISSION: Record<string, Permission> = {
  "/admin": "reports.read",
  "/admin/users": "users.read",
  "/admin/staff": "staff.manage",
  "/admin/kyc": "kyc.review",
  "/admin/deposits": "deposits.review",
  "/admin/withdrawals": "withdrawals.review",
  "/admin/ledger": "ledger.read",
  "/admin/plans": "plans.manage",
  "/admin/trades": "trading.manage",
  "/admin/instruments": "trading.manage",
  "/admin/loans": "loans.review",
  "/admin/referrals": "referrals.manage",
  "/admin/support": "tickets.manage",
  "/admin/cms": "cms.manage",
  "/admin/reports": "reports.read",
  "/admin/audit": "audit.read",
  "/admin/security": "settings.manage",
  "/admin/settings": "settings.manage",
  "/admin/approvals": "ledger.adjust",
};

function AdminNav({
  staff,
  onNavigate,
}: {
  staff: SessionStaff;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const items = ADMIN_NAV.filter((item) => {
    // Security stays visible to every staff member for self-service 2FA; the
    // privileged panels inside the page are gated separately.
    if (item.href === "/admin/security") return true;
    const permission = NAV_PERMISSION[item.href];
    return permission ? can(staff.role, permission) : false;
  });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[68px] flex-col justify-center border-b border-line/70 px-5">
        <Logo size={32} href="/admin" subtitle="Staff portal" />
      </div>

      <nav aria-label="Admin navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-muted/70">
          Operations
        </p>
        {items.map((item) => {
          const active =
            item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[0.83rem] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60",
                active
                  ? "bg-brand/12 text-white ring-1 ring-brand/25"
                  : "text-muted hover:bg-white/[0.04] hover:text-white",
              )}
            >
              {active && (
                <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-[linear-gradient(180deg,#4f8cff,#22d3a7)]" />
              )}
              <Icon
                name={item.icon}
                size={17}
                className={active ? "text-brand-soft" : "text-muted group-hover:text-soft"}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-line/70 p-3">
        <div className="rounded-xl border border-rose/20 bg-rose/[0.06] p-3">
          <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-rose">
            <Icon name="Shield" size={13} /> Privileged area
          </p>
          <p className="mt-1 text-[0.66rem] leading-relaxed text-rose/70">
            Actions are recorded in the audit log with actor, IP and timestamps.
          </p>
        </div>
      </div>
    </div>
  );
}

export function AdminShell({
  staff,
  viewAs,
  children,
}: {
  staff: SessionStaff;
  viewAs?: ViewAsInfo;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { open: menuOpen, setOpen: setMenuOpen, menuRef } = useDismissableMenu("admin-account-menu");
  const router = useRouter();
  const reduce = useReducedMotion();
  const roleLabel = ROLE_LABELS[staff.role] ?? staff.role;

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-ink">
      {viewAs && <ViewAsBanner displayName={viewAs.displayName} email={viewAs.email} />}

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-line/70 bg-ink-2/70 backdrop-blur-xl lg:block">
        <AdminNav staff={staff} />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 cursor-default bg-black/60 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Admin navigation"
              initial={reduce ? { x: 0 } : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduce ? { x: 0 } : { x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
              className="fixed inset-y-0 left-0 z-50 w-[280px] border-r border-line bg-ink-2 lg:hidden"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg border border-line text-soft hover:text-white"
              >
                <Icon name="X" size={16} />
              </button>
              <AdminNav staff={staff} onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-[268px]">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/85 backdrop-blur-xl">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-line text-soft hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
            >
              <Icon name="Menu" size={18} />
            </button>

            <form action="/admin/users" method="get" className="hidden flex-1 items-center gap-2 sm:flex">
              <label htmlFor="admin-global-search" className="sr-only">
                Search users
              </label>
              <div className="flex w-full max-w-[420px] items-center gap-2 rounded-xl border border-line bg-ink-2/70 px-3 focus-within:border-brand/60">
                <Icon name="Search" size={15} className="text-muted" />
                <input
                  id="admin-global-search"
                  name="search"
                  defaultValue=""
                  placeholder="Search users by email, name or ID…"
                  className="h-9 w-full bg-transparent text-[0.8rem] text-white placeholder:text-muted/70 focus:outline-none"
                />
              </div>
              <button type="submit" className="sr-only">
                Search users
              </button>
            </form>

            <div className="ml-auto flex items-center gap-2.5">
              <Badge tone="rose" dot className="hidden sm:inline-flex">
                Staff
              </Badge>
              <Badge tone="neutral" className="hidden md:inline-flex">
                {roleLabel}
              </Badge>

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-xl border border-line bg-ink-2/70 py-1 pl-1 pr-2 hover:border-line-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-[linear-gradient(140deg,#ff9db0,#ff5c7a)] text-[0.68rem] font-bold text-[#2a0710]">
                    {initials(staff.name) || "FM"}
                  </span>
                  <span className="hidden max-w-[120px] truncate text-[0.78rem] font-medium text-soft sm:block">
                    {staff.name}
                  </span>
                  <Icon name="ChevronDown" size={14} className="text-muted" />
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 top-12 w-64 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl"
                    >
                      <div className="border-b border-line px-4 py-3">
                        <p className="truncate text-[0.82rem] font-semibold text-white">
                          {staff.name}
                        </p>
                        <p className="truncate text-[0.7rem] text-muted">{staff.email}</p>
                        <div className="mt-2 flex gap-1.5">
                          <Badge tone="brand">{roleLabel}</Badge>
                          {staff.totpEnabled ? (
                            <Badge tone="teal" dot>
                              2FA on
                            </Badge>
                          ) : (
                            <Badge tone="gold">2FA off</Badge>
                          )}
                        </div>
                      </div>
                      <div className="p-1.5">
                        <Link
                          href="/admin/security"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.8rem] text-soft hover:bg-white/5 hover:text-white"
                        >
                          <Icon name="ShieldCheck" size={15} /> Security settings
                        </Link>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={logout}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.8rem] text-rose hover:bg-rose/10"
                        >
                          <Icon name="LogOut" size={15} /> Sign out
                        </button>
                      </div>
                      <div className="border-t border-line px-4 py-2 text-[0.62rem] text-muted">
                        {BRAND.name} back office · v1.0
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={null}>
            <DeniedBanner />
          </Suspense>
          {children}
        </main>

        <footer className="mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-2 px-4 pb-8 pt-2 text-[0.7rem] text-muted sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            © {new Date().getFullYear()} {BRAND.legalName} · Staff back office
          </p>
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-teal" />
            Demo environment · all data simulated
          </p>
        </footer>
      </div>
    </div>
  );
}
