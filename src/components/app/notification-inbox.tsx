"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn, timeAgo } from "@/lib/utils";
import type { NotificationItem, NotificationType } from "@/lib/notifications";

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

const CATEGORY: Record<string, string> = {
  verification: "Identity",
  kyc: "Identity",
  security: "Security",
  referral: "Referrals",
  deposit: "Funding",
  withdrawal: "Funding",
  transfer: "Funding",
  trade: "Trading",
  plan: "Investments",
  loan: "Credit",
  support: "Support",
};

type FilterKey = "all" | "unread" | "trading" | "funding" | "account" | "services";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "trading", label: "Trading" },
  { key: "funding", label: "Funding" },
  { key: "account", label: "Account" },
  { key: "services", label: "Services" },
];

const FILTER_TYPES: Record<Exclude<FilterKey, "all" | "unread">, NotificationType[]> = {
  trading: ["trade"],
  funding: ["deposit", "withdrawal", "transfer"],
  account: ["verification", "kyc", "security", "referral"],
  services: ["plan", "loan", "support"],
};

function dayLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "Earlier" : date.toISOString().slice(0, 10);
}

export function NotificationInbox({
  initialNotifications,
  initialUnread,
}: {
  initialNotifications: NotificationItem[];
  initialUnread: number;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialNotifications);
  const [unread, setUnread] = useState(initialUnread);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setItems(initialNotifications);
    setUnread(initialUnread);
  }, [initialNotifications, initialUnread]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "unread" && item.read) return false;
      if (filter !== "all" && filter !== "unread" && !FILTER_TYPES[filter].includes(item.type)) return false;
      if (q && !`${item.title} ${item.body} ${CATEGORY[item.type] ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, filter, query]);

  const groups = useMemo(() => {
    const result: { label: string; items: NotificationItem[] }[] = [];
    for (const item of filtered) {
      const label = dayLabel(item.createdAt);
      let group = result.find((entry) => entry.label === label);
      if (!group) {
        group = { label, items: [] };
        result.push(group);
      }
      group.items.push(item);
    }
    return result;
  }, [filtered]);

  async function markRead(id?: string) {
    setError(null);
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : { all: true }),
      });
      if (!response.ok) throw new Error("Could not update notifications.");
      const target = id ? items.find((item) => item.id === id) : null;
      setItems((current) =>
        current.map((item) => (!id || item.id === id ? { ...item, read: true } : item)),
      );
      setUnread((count) => {
        if (!id) return 0;
        return target && !target.read ? Math.max(0, count - 1) : count;
      });
      router.refresh();
    } catch {
      setError("We could not update your notifications. Please try again.");
    }
  }

  function refresh() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/notifications?limit=100", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not load notifications.");
        const json = (await response.json()) as {
          notifications?: NotificationItem[];
          unread?: number;
        };
        if (Array.isArray(json.notifications)) setItems(json.notifications);
        if (typeof json.unread === "number") setUnread(json.unread);
      } catch {
        setError("We could not refresh your notifications. Please try again.");
      }
    });
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel/80 panel-glow">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((entry) => {
            const active = filter === entry.key;
            const types = FILTER_TYPES[entry.key as Exclude<FilterKey, "all" | "unread">];
            const count =
              entry.key === "unread"
                ? unread
                : entry.key === "all"
                  ? items.length
                  : items.filter((item) => types.includes(item.type)).length;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setFilter(entry.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.76rem] font-semibold transition-colors",
                  active
                    ? "bg-brand/15 text-brand-soft ring-1 ring-brand/30"
                    : "text-muted hover:bg-white/[0.04] hover:text-fg",
                )}
              >
                {entry.label}
                <span className={cn("tabular text-[0.66rem]", active ? "text-brand-soft/80" : "text-muted/70")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[180px] flex-1 lg:w-64 lg:flex-none">
            <Icon name="Search" size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search notifications"
              aria-label="Search notifications"
              className="h-9 w-full rounded-xl border border-line bg-ink-2/70 pl-9 pr-3 text-[0.78rem] text-fg placeholder:text-muted focus:border-brand/50 focus:outline-none"
            />
          </label>
          <Button type="button" variant="ghost" size="sm" onClick={refresh} loading={pending} aria-label="Refresh notifications">
            <Icon name="RefreshCw" size={14} />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => markRead()}
            disabled={pending || unread === 0}
          >
            <Icon name="CheckCheck" size={14} /> Mark all read
          </Button>
        </div>
      </div>

      {error && (
        <div className="border-b border-rose/20 bg-rose/[0.07] px-4 py-2 text-[0.76rem] text-rose">
          {error}
        </div>
      )}

      {groups.length === 0 ? (
        <EmptyState
          icon={query ? "Search" : "Inbox"}
          title={query ? "No matching notifications" : "Nothing here yet"}
          description={
            query
              ? "Try a different search term or clear the filter."
              : "Account, trading and funding updates will appear in this inbox."
          }
        />
      ) : (
        <div className="divide-y divide-line/70">
          {groups.map((group) => (
            <section key={group.label}>
              <div className="flex items-center gap-3 bg-ink-2/40 px-4 py-2">
                <span className="text-[0.66rem] font-semibold uppercase tracking-[0.14em] text-muted">
                  {group.label}
                </span>
                <span className="h-px flex-1 bg-line/70" />
                <span className="text-[0.66rem] text-muted/70">{group.items.length}</span>
              </div>
              <ul className="divide-y divide-line/50">
                {group.items.map((item) => (
                  <li key={item.id} className={cn("flex items-stretch gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.02]", !item.read && "bg-brand/[0.035]")}>
                    <span className={cn(
                      "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border text-brand-soft",
                      !item.read ? "border-brand/25 bg-brand/10" : "border-line bg-ink-2/70",
                    )}>
                      <Icon name={ICONS[item.type] ?? "Bell"} size={15} />
                    </span>
                    <Link
                      href={HREFS[item.type] ?? "/dashboard"}
                      onClick={(event) => {
                        event.preventDefault();
                        const href = HREFS[item.type] ?? "/dashboard";
                        if (item.read) {
                          router.push(href);
                          return;
                        }
                        void markRead(item.id).finally(() => router.push(href));
                      }}
                      className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.86rem] font-semibold text-fg">{item.title}</p>
                        {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-label="Unread" />}
                        <span className="text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-muted">
                          {CATEGORY[item.type] ?? "Account"}
                        </span>
                      </div>
                      {item.body && (
                        <p className="mt-1 max-w-3xl text-[0.78rem] leading-relaxed text-soft">{item.body}</p>
                      )}
                      <p className="mt-1.5 text-[0.68rem] text-muted">
                        {mounted ? timeAgo(item.createdAt) : item.createdAt.slice(0, 10)}
                      </p>
                    </Link>
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => markRead(item.id)}
                        disabled={pending}
                        className="self-center rounded-lg px-2.5 py-1.5 text-[0.7rem] font-semibold text-brand-soft transition-colors hover:bg-brand/10 disabled:opacity-50"
                      >
                        Mark read
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
