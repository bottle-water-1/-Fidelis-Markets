import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { NotificationInbox } from "@/components/app/notification-inbox";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser("/notifications");
  const db = await getDb();
  const [items, unread] = await Promise.all([
    listNotifications(db, user.id, 100),
    unreadNotificationCount(db, user.id),
  ]);

  const funding = items.filter((item) => ["deposit", "withdrawal", "transfer"].includes(item.type)).length;
  const account = items.filter((item) => ["verification", "kyc", "security", "referral"].includes(item.type)).length;
  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand" dot>Account inbox</Badge>
            {unread > 0 && <Badge tone="gold">{unread} unread</Badge>}
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Notification inbox
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            {todayLabel} · Account, funding and trading updates in one place.
          </p>
        </div>
        <ButtonLink href="/dashboard" variant="secondary" size="md">
          <Icon name="LayoutDashboard" size={16} /> Back to dashboard
        </ButtonLink>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total notifications" value={String(items.length)} sub="Most recent 100" icon={<Icon name="Bell" size={17} />} />
        <Stat label="Unread" value={String(unread)} sub={unread ? "Waiting for review" : "You are all caught up"} tone={unread ? "gold" : undefined} icon={<Icon name="Inbox" size={17} />} />
        <Stat label="Funding updates" value={String(funding)} sub="Deposits, withdrawals, transfers" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Account updates" value={String(account)} sub="Identity and security" icon={<Icon name="ShieldCheck" size={17} />} />
      </div>

      <NotificationInbox initialNotifications={items} initialUnread={unread} />

      <p className="text-[0.68rem] text-muted/70">
        Messages are kept in this inbox for your account. Open an item to go to the related workspace; use Mark all read to clear your unread count.
        {items.length > 0 && ` Oldest item shown: ${formatDate(items[items.length - 1].createdAt)}.`}
      </p>
    </div>
  );
}
