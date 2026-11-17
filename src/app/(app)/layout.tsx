import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { userCashBalanceCents } from "@/lib/ledger";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { getQuotes } from "@/lib/market";
import { getLocale } from "@/lib/i18n-server";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = { title: "Account" };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [locale, db] = await Promise.all([getLocale(), getDb()]);
  const [balanceCents, notifications, unread] = await Promise.all([
    userCashBalanceCents(db, user.id),
    listNotifications(db, user.id, 8),
    unreadNotificationCount(db, user.id),
  ]);

  return (
    <AppShell
      user={user}
      balanceCents={balanceCents}
      locale={locale}
      quotes={getQuotes(["BTC", "ETH", "SOL", "EURUSD", "GBPUSD", "AAPL", "TSLA"])}
      notifications={notifications}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
