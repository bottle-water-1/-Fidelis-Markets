import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { userCashBalanceCents } from "@/lib/ledger";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { getPlatformStatus } from "@/lib/platform-status";
import { getLocale } from "@/lib/i18n-server";
import { getQuotes } from "@/lib/market";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = { title: "Account" };

const TICKER_SYMBOLS = ["BTC", "ETH", "SOL", "EURUSD", "GBPUSD", "AAPL"];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [locale, db] = await Promise.all([getLocale(), getDb()]);
  const [balanceCents, notifications, unread, platformStatus] = await Promise.all([
    userCashBalanceCents(db, user.id),
    listNotifications(db, user.id, 8),
    unreadNotificationCount(db, user.id),
    getPlatformStatus(db),
  ]);
  const quotes = getQuotes(TICKER_SYMBOLS);

  return (
    <AppShell
      user={user}
      balanceCents={balanceCents}
      locale={locale}
      notifications={notifications}
      unread={unread}
      platformStatus={platformStatus}
      quotes={quotes}
      viewAs={
        user.viewAs ? { displayName: user.viewAs.displayName } : null
      }
    >
      {children}
    </AppShell>
  );
}
