"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useDismissableMenu } from "@/lib/use-dismissable-menu";
import { LOCALE_COOKIE, translate, type Locale } from "@/lib/i18n";
import { ISO639_3_COUNT, languagesMatching, nativeLabel } from "@/lib/languages";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({
  locale,
  compact = false,
  className,
}: {
  locale: Locale;
  compact?: boolean;
  className?: string;
}) {
  const panelId = useId();
  const { open, setOpen, menuRef } = useDismissableMenu("locale-switcher");
  const [value, setValue] = useState<Locale>(locale);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => setValue(locale), [locale]);
  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  // Keep every picker instance (desktop, mobile drawer, mobile floating) in sync.
  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === "string") setValue(detail);
    };
    window.addEventListener("fm:localechange", sync);
    return () => window.removeEventListener("fm:localechange", sync);
  }, []);

  const filtered = useMemo(() => languagesMatching(query), [query]);
  const label = nativeLabel(value);

  async function change(next: Locale) {
    if (next === value) return;
    setPending(true);
    setError("");
    const previous = value;
    setValue(next);
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    try {
      const response = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Could not save language preference");
      setQuery("");
      window.dispatchEvent(new CustomEvent("fm:localechange", { detail: next }));
    } catch {
      setValue(previous);
      document.cookie = `${LOCALE_COOKIE}=${previous}; path=/; max-age=31536000; samesite=lax`;
      setError("Language could not be saved. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div ref={menuRef} data-no-translate className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        disabled={pending}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={translate(value, "locale.label")}
        className={cn(
          "flex items-center gap-2 rounded-xl border border-line bg-ink-2/70 text-soft transition-colors hover:border-line-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:opacity-60",
          compact ? "h-9 px-2.5" : "h-10 px-3",
        )}
      >
        <Icon name="Globe" size={compact ? 15 : 16} className="shrink-0 text-muted" />
        <span suppressHydrationWarning className="max-w-[110px] truncate text-[0.75rem] font-semibold">
          {label}
        </span>
        <Icon
          name="ChevronDown"
          size={13}
          className={cn("shrink-0 text-muted transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute bottom-full left-0 z-50 mb-2 w-[min(88vw,320px)] overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl"
        >
          <div className="border-b border-line p-2">
            <div className="flex items-center gap-2 rounded-lg border border-line bg-ink-2 px-2.5 focus-within:border-brand/60">
              <Icon name="Search" size={14} className="shrink-0 text-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setOpen(false);
                }}
                placeholder={`Search ${ISO639_3_COUNT.toLocaleString()} languages…`}
                aria-label="Search languages"
                className="h-9 w-full bg-transparent text-[0.78rem] text-white placeholder:text-muted/70 focus:outline-none"
              />
            </div>
          </div>

          <ul className="max-h-64 overflow-y-auto p-1.5" role="listbox" aria-label="Languages">
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-[0.78rem] text-muted">
                No languages match “{query}”.
              </li>
            ) : (
              filtered.map((entry) => (
                <li key={entry.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={entry.code === value}
                    onClick={() => {
                      void change(entry.code);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[0.78rem] transition-colors",
                      entry.code === value
                        ? "bg-brand/12 text-white"
                        : "text-soft hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <span className="flex-1 truncate">{entry.nativeLabel}</span>
                    <span className="text-[0.62rem] uppercase tracking-wide text-muted/70">
                      {entry.code}
                    </span>
                    {entry.code === value && <Icon name="Check" size={13} className="text-teal" />}
                  </button>
                </li>
              ))
            )}
          </ul>

          {error && (
            <p role="alert" className="border-t border-line px-3 py-2 text-[0.7rem] text-rose">
              {error}
            </p>
          )}
          <p className="border-t border-line px-3 py-2 text-[0.62rem] text-muted">
            {pending
              ? "Saving and translating…"
              : "The full interface is translated automatically. Type to search all ISO 639-3 languages."}
          </p>
        </div>
      )}
    </div>
  );
}
