"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { applyLocale, initTranslator } from "@/lib/client-translate";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n";
import { isKnownLanguage } from "@/lib/languages";

const COOKIE_PATTERN = /(?:^|;\s*)fm_locale=([^;]+)/;

function readCookie(): string | null {
  const match = document.cookie.match(COOKIE_PATTERN);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function writeCookie(locale: string): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Applies the active locale to the visible DOM, detects the device language on
 * first visit, and keeps client-side navigation translated. The marketing and
 * account pages render English source text on the server; this component is
 * what makes the selected language visible everywhere.
 */
export function TranslationBootstrap({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const active = useRef<Locale>(locale);

  useEffect(() => {
    initTranslator();

    let effective: string = locale;
    const saved = readCookie();

    if (saved && isKnownLanguage(saved)) {
      effective = saved.toLowerCase();
    } else {
      const device = (navigator.languages?.[0] ?? navigator.language ?? "").toLowerCase();
      const base = device.split("-")[0] ?? "";
      effective = isKnownLanguage(base) ? base : locale;
      writeCookie(effective);
    }

    active.current = effective;
    applyLocale(effective);

    const onLocaleChange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail !== "string" || !isKnownLanguage(detail)) return;
      active.current = detail;
      writeCookie(detail);
      applyLocale(detail);
    };
    window.addEventListener("fm:localechange", onLocaleChange);
    return () => window.removeEventListener("fm:localechange", onLocaleChange);
  }, [locale]);

  useEffect(() => {
    // Client navigation replaces page content; translate it once it is mounted.
    const timer = setTimeout(() => applyLocale(active.current), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
}
