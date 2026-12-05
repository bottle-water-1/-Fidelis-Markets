"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/icon";
import { timeAgo } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useDismissableMenu } from "@/lib/use-dismissable-menu";
import type { NotificationItem } from "@/lib/notifications";

const ICONS: Record<string, IconName> = {
  verification: "Mail",
  kyc: "Fingerprint",
  deposit: "ArrowDownToLine",
  withdrawal: "ArrowUpFromLine",
  transfer: "Send",
  trade: "CandlestickChart",
  plan: "Layers",
  loan: "Banknote",
  referral: "Gift",
  support: "LifeBuoy",
  security: "ShieldCheck",
};

const HREFS: Record<string, string> = {
  verification: "/verify",
  kyc: "/verify",
  deposit: "/wallet/deposit",
  withdrawal: "/wallet/withdraw",
  transfer: "/wallet/transfer",
  trade: "/trade/demo/dashboard",
  plan: "/investments/portfolio",
  loan: "/credit/history",
  referral: "/referrals",
  support: "/support",
  security: "/profile",
};

export function NotificationsPanel({
  initialNotifications,
  initialUnread,
}: {
  initialNotifications: NotificationItem[];
  initialUnread: number;
}) {
  const router = useRouter();
  const { open, setOpen, menuRef } = useDismissableMenu("notifications");
  const [items, setItems] = useState(initialNotifications);
  const [unread, setUnread] = useState(initialUnread);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setItems(initialNotifications);
    setUnread(initialUnread);
  }, [initialNotifications, initialUnread]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications?limit=8", { cache: "no-store" });
      if (!response.ok) return;
      const json = (await response.json()) as { notifications?: NotificationItem[]; unread?: number };
      if (Array.isArray(json.notifications)) setItems(json.notifications);
      if (typeof json.unread === "number") setUnread(json.unread);
    } catch {
      // Keep the last good snapshot if the network is unavailable.
    }
  }, []);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  async function markRead(id?: string) {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : { all: true }),
      });
      if (!response.ok) throw new Error("Could not update notifications.");
      const target = id ? items.find((item) => item.id === id) : null;
      setItems((current) =>
        current.map((item) => (id ? (item.id === id ? { ...item, read: true } : item) : { ...item, read: true })),
      );
      setUnread((count) => {
        if (!id) return 0;
        return target && !target.read ? Math.max(0, count - 1) : count;
      });
      await refresh();
      router.refresh();
    } catch {
      setError("We could not update your notifications. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    setOpen((value) => !value);
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        aria-controls="notifications-panel"
        className="relative grid h-9 w-9 place-items-center rounded-lg border border-line text-soft transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
      >
        <Icon name="Bell" size={17} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose px-1 text-[0.55rem] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          id="notifications-panel"
          className="fixed inset-x-3 top-[76px] z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-panel shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:max-h-none sm:w-[min(92vw,360px)] sm:overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <p className="text-[0.86rem] font-bold text-fg">Notifications</p>
              <p className="text-[0.66rem] text-muted">
                {unread > 0 ? `${unread} unread` : "You’re all caught up"}
              </p>
            </div>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void markRead()}
                disabled={loading}
                className="text-[0.7rem] font-semibold text-brand-soft hover:underline disabled:opacity-50"
              >
                Mark all read
              </button>
            )}
          </div>
          {error && (
            <p className="border-b border-rose/20 bg-rose/[0.07] px-4 py-2 text-[0.72rem] text-rose">{error}</p>
          )}
          <div className="max-h-[340px] overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Icon name="Inbox" size={22} className="mx-auto text-muted" />
                <p className="mt-2 text-[0.82rem] font-semibold text-fg">No notifications yet</p>
                <p className="mt-1 text-[0.72rem] text-muted">
                  Account, trade and funding updates will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line/70" aria-live="polite">
                {items.map((item) => {
                  const href = HREFS[item.type] ?? "/dashboard";
                  return (
                    <li key={item.id}>
                      <Link
                        href={href}
                        onClick={(event) => {
                          event.preventDefault();
                          setOpen(false);
                          void markRead(item.id).finally(() => router.push(href));
                        }}
                        className={cn(
                          "flex gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]",
                          !item.read && "bg-brand/[0.05]",
                        )}
                      >
                        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-ink-2/70 text-brand-soft">
                          <Icon name={ICONS[item.type] ?? "Bell"} size={14} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[0.78rem] font-semibold text-fg">
                              {item.title}
                            </span>
                            {!item.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />}
                          </span>
                          {item.body && (
                            <span className="mt-0.5 block line-clamp-2 text-[0.7rem] leading-relaxed text-muted">
                              {item.body}
                            </span>
                          )}
                          <span className="mt-1 block text-[0.62rem] text-muted/70">
                            {mounted ? timeAgo(item.createdAt) : item.createdAt.slice(0, 10)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="border-t border-line px-4 py-2.5 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-[0.72rem] font-semibold text-brand-soft hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
