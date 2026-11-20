import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { userCashBalanceCents } from "@/lib/ledger";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { getLocale } from "@/lib/i18n-server";
import { getUserControls } from "@/lib/user-controls";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = { title: "Account" };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [locale, db] = await Promise.all([getLocale(), getDb()]);
  const [balanceCents, notifications, unread, controls] = await Promise.all([
    userCashBalanceCents(db, user.id),
    listNotifications(db, user.id, 8),
    unreadNotificationCount(db, user.id),
    getUserControls(db, user.id),
  ]);

  return (
    <AppShell
      user={user}
      balanceCents={balanceCents}
      locale={locale}
      notifications={notifications}
      unread={unread}
      controls={{
        upgradeSignal: controls.upgradeSignal,
        upgradePlan: controls.upgradePlan,
        signalStrength: controls.signalStrength,
      }}
    >
      {children}
    </AppShell>
  );
}
