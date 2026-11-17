import "server-only";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n";

export { LOCALE_COOKIE };

/** Resolves locale from an explicit user preference, then the Accept-Language header. */
export async function getLocale(): Promise<Locale> {
  const jar = await cookies();
  const preferred = jar.get(LOCALE_COOKIE)?.value;
  if (isLocale(preferred)) return preferred;

  const h = await headers();
  const header = h.get("accept-language") ?? "";
  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase() ?? "";
    const base = tag.split("-")[0] ?? "";
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}
