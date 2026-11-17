"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { APP_NAV } from "@/lib/brand";
import { useDismissableMenu } from "@/lib/use-dismissable-menu";

const ITEMS = APP_NAV.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

export function QuickSearch() {
  const [query, setQuery] = useState("");
  const { open, setOpen, menuRef } = useDismissableMenu("app-search");
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ITEMS.slice(0, 6);
    return ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q),
    ).slice(0, 8);
  }, [query]);

  return (
    <div ref={menuRef} className="relative hidden sm:block">
      <label htmlFor="app-search" className="sr-only">
        Search account sections
      </label>
      <Icon name="Search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        id="app-search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 140)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        placeholder="Search sections, markets, plans…"
        aria-expanded={open}
        aria-controls="app-search-results"
        autoComplete="off"
        className="h-9 w-[210px] rounded-xl border border-line bg-ink-2/70 pl-9 pr-3 text-[0.78rem] text-white placeholder:text-muted/70 focus:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/15 xl:w-[280px]"
      />
      {open && (
        <div
          id="app-search-results"
          className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl"
        >
          {results.length === 0 ? (
            <p className="px-4 py-4 text-[0.78rem] text-muted">
              No sections match “{query}”.
            </p>
          ) : (
            <ul className="max-h-[320px] overflow-y-auto p-1.5" role="list">
              {results.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => {
                      setOpen(false);
                      setQuery("");
                    }}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[0.78rem] text-soft transition-colors hover:bg-white/5 hover:text-white"
                  >
                    <Icon name={item.icon} size={15} className="text-muted" />
                    <span className="flex-1 truncate">{item.label}</span>
                    <span className="truncate text-[0.64rem] text-muted/70">{item.group}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
