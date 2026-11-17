"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Logo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { APP_NAV, BRAND } from "@/lib/brand";
import type { Locale } from "@/lib/i18n";
import { cn, formatMoney, initials, titleCase } from "@/lib/utils";
import type { SessionUser } from "@/lib/auth/session";
import type { Quote } from "@/lib/market";
import { MarketTicker } from "@/components/app/market-ticker";
import { NotificationsPanel } from "@/components/app/notifications-panel";
import { QuickSearch } from "@/components/app/quick-search";
import { QuickTrade } from "@/components/app/quick-trade";
import { useDismissableMenu } from "@/lib/use-dismissable-menu";

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
};

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  href,
  icon,
  label,
  active,
  onNavigate,
}: {
  href: string;
  icon: string;
  label: string;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[0.83rem] font-medium transition-all",
        active
          ? "bg-brand/12 text-white ring-1 ring-brand/25"
          : "text-muted hover:bg-white/[0.04] hover:text-white",
      )}
    >
      {active && (
        <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-[linear-gradient(180deg,#4f8cff,#22d3a7)]" />
      )}
      <Icon
        name={icon}
        size={17}
        className={cn(active ? "text-brand-soft" : "text-muted group-hover:text-soft")}
      />
      <span className="flex-1 truncate">{label}</span>
    </Link>
  );
}

function Sidebar({ locale, onNavigate }: { locale: Locale; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[68px] items-center border-b border-line/70 px-5">
        <Logo size={34} href="/dashboard" />
      </div>

      <nav aria-label="Account navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {APP_NAV.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1.5 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-muted/70">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.href}
                  href={item.href}
                  icon={item.icon}
                  label={item.label}
                  active={isActive(pathname, item.href)}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-line/70 p-3">
        <div className="rounded-xl border border-gold/20 bg-gold/[0.06] p-3">
          <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-gold">
            <Icon name="FlaskConical" size={13} /> Demo environment
          </p>
          <p className="mt-1 text-[0.66rem] leading-relaxed text-gold/70">
            All balances and trades are simulated. No real funds are held.
          </p>
        </div>
        <div className="mt-3">
          <LocaleSwitcher locale={locale} className="w-full" />
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  balanceCents,
  locale,
  quotes,
  notifications,
  unread,
  children,
}: {
  user: SessionUser;
  balanceCents: number;
  locale: Locale;
  quotes: Quote[];
  notifications: Notification[];
  unread: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { open: menuOpen, setOpen: setMenuOpen, menuRef } = useDismissableMenu("account-menu");
  const router = useRouter();
  const reduce = useReducedMotion();
  const pathname = usePathname();
  const name = user.displayName || `${user.firstName} ${user.lastName}`.trim() || user.email;
  const pageTitle =
    APP_NAV.flatMap((group) => group.items).find((item) => isActive(pathname, item.href))?.label ??
    titleCase(pathname.split("/").filter(Boolean).at(-1) ?? "Account");

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-ink">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-line/70 bg-ink-2/70 backdrop-blur-xl lg:block">
        <Sidebar locale={locale} />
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
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={reduce ? { x: 0 } : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduce ? { x: 0 } : { x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
              id="app-navigation-drawer"
              className="fixed inset-y-0 left-0 z-50 w-[280px] border-r border-line bg-ink-2 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Account navigation"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg border border-line text-muted hover:text-white"
              >
                <Icon name="X" size={16} />
              </button>
              <Sidebar locale={locale} onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {!mobileOpen && (
        <div className="fixed bottom-4 left-4 z-40 lg:hidden">
          <LocaleSwitcher locale={locale} compact />
        </div>
      )}

      <div className="lg:pl-[268px]">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/90 backdrop-blur-xl">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-line text-soft lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              aria-controls="app-navigation-drawer"
            >
              <Icon name="Menu" size={18} />
            </button>

            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-[0.9rem] font-semibold text-white">{pageTitle}</p>
              <p className="text-[0.64rem] text-muted">{BRAND.name}</p>
            </div>

            <div className="ml-auto flex items-center gap-2.5">
              <QuickSearch />
              <QuickTrade symbols={quotes.map((q) => q.symbol)} />
              <Badge tone="gold" dot className="hidden sm:inline-flex">
                Demo
              </Badge>
              <div className="hidden rounded-xl border border-line bg-ink-2/70 px-3 py-1.5 text-right xl:block">
                <p className="text-[0.58rem] uppercase tracking-[0.14em] text-muted">Available</p>
                <p className="tabular text-[0.82rem] font-bold text-white">
                  {formatMoney(balanceCents)}
                </p>
              </div>
              <NotificationsPanel initialNotifications={notifications} initialUnread={unread} />

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((value) => !value)}
                  className="flex items-center gap-2 rounded-xl border border-line bg-ink-2/70 py-1 pl-1 pr-2 hover:border-line-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                  aria-expanded={menuOpen}
                  aria-controls="avatar-menu"
                  aria-label="Account menu"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-[linear-gradient(140deg,#5c95ff,#22d3a7)] text-[0.68rem] font-bold text-[#04121f]">
                    {initials(name) || "FM"}
                  </span>
                  <span className="hidden max-w-[110px] truncate text-[0.78rem] font-medium text-soft sm:block">
                    {name}
                  </span>
                  <Icon name="ChevronDown" size={14} className="text-muted" />
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      id="avatar-menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 top-12 w-60 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl"
                    >
                      <div className="border-b border-line px-4 py-3">
                        <p className="truncate text-[0.82rem] font-semibold text-white">{name}</p>
                        <p className="truncate text-[0.7rem] text-muted">{user.email}</p>
                      </div>
                      <div className="p-1.5">
                        <Link href="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.8rem] text-soft hover:bg-white/5 hover:text-white">
                          <Icon name="UserCog" size={15} /> Profile settings
                        </Link>
                        <Link href="/verify" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.8rem] text-soft hover:bg-white/5 hover:text-white">
                          <Icon name="ShieldCheck" size={15} /> Identity verification
                        </Link>
                        <Link href="/wallet/connect" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.8rem] text-soft hover:bg-white/5 hover:text-white">
                          <Icon name="Wallet" size={15} /> Connect wallet
                        </Link>
                        <button type="button" onClick={() => void logout()} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.8rem] text-rose hover:bg-rose/10">
                          <Icon name="LogOut" size={15} /> Sign out
                        </button>
                      </div>
                      <div className="border-t border-line px-4 py-2 text-[0.62rem] text-muted">
                        {BRAND.name} · Demo environment
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          <div className="border-t border-line/50 bg-ink-2/40 px-4 py-1.5 sm:px-6">
            <MarketTicker initial={quotes} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <footer className="mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-2 px-4 pb-8 pt-2 text-[0.7rem] text-muted sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} {BRAND.legalName} · Demo environment</p>
          <div className="flex items-center gap-4">
            <Link href="/support" className="hover:text-soft">Support</Link>
            <Link href="/legal/terms" className="hover:text-soft">Terms</Link>
            <Link href="/legal/privacy" className="hover:text-soft">Privacy</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
