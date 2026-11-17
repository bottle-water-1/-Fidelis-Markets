"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import {
  LOCALE_COOKIE,
  LOCALE_LABELS,
  LOCALES,
  translate,
  type Locale,
} from "@/lib/i18n";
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
  const router = useRouter();
  const [value, setValue] = useState<Locale>(locale);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const change = async (next: Locale) => {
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
      router.refresh();
    } catch {
      setValue(previous);
      document.cookie = `${LOCALE_COOKIE}=${previous}; path=/; max-age=31536000; samesite=lax`;
      setError("Language could not be saved. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={cn("relative", className)}>
      <label htmlFor="locale-switcher" className="sr-only">
        {translate(value, "locale.label")}
      </label>
      <Icon name="Globe" size={compact ? 15 : 16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <select
        id="locale-switcher"
        value={value}
        disabled={pending}
        onChange={(event) => change(event.target.value as Locale)}
        aria-label={translate(value, "locale.label")}
        aria-describedby={error ? "locale-error" : undefined}
        className={cn(
          "appearance-none rounded-lg border border-line bg-ink-2 pl-9 pr-8 text-[0.75rem] font-semibold text-soft transition-colors hover:border-line-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:opacity-60",
          compact ? "h-9" : "h-10",
        )}
      >
        {LOCALES.map((item) => (
          <option key={item} value={item}>
            {LOCALE_LABELS[item]}
          </option>
        ))}
      </select>
      <Icon name="ChevronDown" size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" />
      {error && (
        <p id="locale-error" role="alert" className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-rose/30 bg-panel p-2 text-[0.7rem] text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
