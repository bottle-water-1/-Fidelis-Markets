import { LANGUAGES_6393 } from "@/lib/language-codes-6393";
import {
  LOCALE_ENGLISH_LABELS,
  LOCALE_LABELS,
  LOCALES,
  type Locale,
} from "@/lib/i18n";

export type LanguageEntry = {
  /** Code used by the picker and stored in the locale cookie. */
  code: string;
  /** Name shown in the picker, in the language itself where possible. */
  nativeLabel: string;
  /** English name, used as a search fallback. */
  englishLabel: string;
  standard: "639-1" | "639-3";
  /** Registry classification: living, historical, extinct, etc. */
  type: string;
};

function buildEntries(): LanguageEntry[] {
  const seen = new Set<string>();
  const entries: LanguageEntry[] = [];

  // ISO 639-1 first: these are the "common" languages shown before any search.
  for (const code of LOCALES) {
    seen.add(code);
    entries.push({
      code,
      nativeLabel: LOCALE_LABELS[code] ?? code,
      englishLabel: LOCALE_ENGLISH_LABELS[code] ?? code,
      standard: "639-1",
      type: "living",
    });
  }

  // ISO 639-3 fills out the full registry. The catalogue already provides an
  // English name, which is a clear label even where Intl has no native name.
  for (const [code, name, type] of LANGUAGES_6393) {
    if (seen.has(code)) continue;
    seen.add(code);
    entries.push({
      code,
      nativeLabel: name,
      englishLabel: name,
      standard: "639-3",
      type,
    });
  }

  return entries;
}

/** Every selectable language: all ISO 639-1 codes plus all ISO 639-3 codes. */
export const ALL_LANGUAGES: readonly LanguageEntry[] = buildEntries();
export const ALL_LOCALES: readonly Locale[] = ALL_LANGUAGES.map((entry) => entry.code);

const BY_CODE = new Map(ALL_LANGUAGES.map((entry) => [entry.code, entry]));

export const ISO639_1_COUNT = LOCALES.length;
export const ISO639_3_COUNT = LANGUAGES_6393.length;
export const ALL_LANGUAGE_COUNT = ALL_LANGUAGES.length;

export function isKnownLanguage(code: string | null | undefined): boolean {
  if (!code) return false;
  return BY_CODE.has(code.toLowerCase());
}

export function languageEntry(code: string): LanguageEntry | undefined {
  return BY_CODE.get(code.toLowerCase());
}

export function nativeLabel(code: string): string {
  return BY_CODE.get(code.toLowerCase())?.nativeLabel ?? code;
}

export function englishLabel(code: string): string {
  return BY_CODE.get(code.toLowerCase())?.englishLabel ?? code;
}

/**
 * Languages for the picker. Without a query only the compact ISO 639-1 set is
 * returned; a query searches the full 639-3 registry. Results are ranked so
 * exact code matches and prefix matches come first and are capped for the DOM.
 */
export function languagesMatching(query: string, limit = 80): LanguageEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_LANGUAGES.filter((entry) => entry.standard === "639-1");

  const exact: LanguageEntry[] = [];
  const prefix: LanguageEntry[] = [];
  const contains: LanguageEntry[] = [];

  for (const entry of ALL_LANGUAGES) {
    const code = entry.code.toLowerCase();
    const native = entry.nativeLabel.toLowerCase();
    const english = entry.englishLabel.toLowerCase();

    if (code === q) {
      exact.push(entry);
    } else if (code.startsWith(q) || native.startsWith(q) || english.startsWith(q)) {
      prefix.push(entry);
    } else if (code.includes(q) || native.includes(q) || english.includes(q)) {
      contains.push(entry);
    }
  }

  return [...exact, ...prefix, ...contains].slice(0, limit);
}
