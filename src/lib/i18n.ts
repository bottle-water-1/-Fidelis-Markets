/**
 * Lightweight i18n. The picker exposes every ISO 639-1 and ISO 639-3 language.
 * English and Estonian ship a small static catalogue for server-side labels;
 * the client translation layer makes the whole visible interface follow the
 * selected locale for every other language. Intl always uses the live locale.
 */
export const TRANSLATED_LOCALES = ["en", "et"] as const;
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];
/** Language code (ISO 639-1, optionally a regional tag); catalogue lookup uses its base language. */
export type Locale = string;

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "fm_locale";

/** ISO 639-1 codes — the practical set of languages with a two-letter tag. */
export const LOCALES: readonly Locale[] = [
  "aa", "ab", "ae", "af", "ak", "am", "an", "ar", "as", "av", "ay", "az",
  "ba", "be", "bg", "bh", "bi", "bm", "bn", "bo", "br", "bs",
  "ca", "ce", "ch", "co", "cr", "cs", "cu", "cv", "cy",
  "da", "de", "dv", "dz",
  "ee", "el", "en", "eo", "es", "et", "eu",
  "fa", "ff", "fi", "fj", "fo", "fr", "fy",
  "ga", "gd", "gl", "gn", "gu", "gv",
  "ha", "he", "hi", "ho", "hr", "ht", "hu", "hy", "hz",
  "ia", "id", "ie", "ig", "ii", "ik", "io", "is", "it", "iu",
  "ja", "jv",
  "ka", "kg", "ki", "kj", "kk", "kl", "km", "kn", "ko", "kr", "ks", "ku", "kv", "kw", "ky",
  "la", "lb", "lg", "li", "ln", "lo", "lt", "lu", "lv",
  "mg", "mh", "mi", "mk", "ml", "mn", "mr", "ms", "mt", "my",
  "na", "nb", "nd", "ne", "ng", "nl", "nn", "no", "nr", "nv", "ny",
  "oc", "oj", "om", "or", "os",
  "pa", "pi", "pl", "ps", "pt",
  "qu",
  "rm", "rn", "ro", "ru", "rw",
  "sa", "sc", "sd", "se", "sg", "si", "sk", "sl", "sm", "sn", "so", "sq", "sr", "ss", "st", "su", "sv", "sw",
  "ta", "te", "tg", "th", "ti", "tk", "tl", "tn", "to", "tr", "ts", "tt", "tw", "ty",
  "ug", "uk", "ur", "uz",
  "ve", "vi", "vo",
  "wa", "wo",
  "xh",
  "yi", "yo",
  "za", "zh", "zu",
];

function displayName(code: string, inLanguage: string): string {
  try {
    return new Intl.DisplayNames([inLanguage], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Native names for the picker, e.g. "Deutsch", "中文", "Eesti". */
export const LOCALE_LABELS: Record<string, string> = Object.fromEntries(
  LOCALES.map((code) => [code, displayName(code, code)]),
);

/** English names as a search fallback, e.g. typing "German" finds "de". */
export const LOCALE_ENGLISH_LABELS: Record<string, string> = Object.fromEntries(
  LOCALES.map((code) => [code, displayName(code, DEFAULT_LOCALE)]),
);

export function baseLocale(locale: Locale): string {
  return locale.toLowerCase().split("-")[0] ?? DEFAULT_LOCALE;
}

export function isLocale(value: string | null | undefined): value is Locale {
  if (!value) return false;
  const tag = value.toLowerCase();
  // ISO 639-1 (two letters) and ISO 639-3 (three letters), with optional
  // BCP 47 region/script subtags.
  return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(tag);
}

const en: Record<string, string> = {
  "nav.home": "Home",
  "nav.about": "About",
  "nav.products": "Products",
  "nav.plans": "Plans",
  "nav.faq": "FAQ",
  "nav.contact": "Contact",
  "nav.overview": "Overview",
  "nav.investments": "Portfolio & Investments",
  "nav.trading": "Trading & Markets",
  "nav.wallet": "Wallet & Funds",
  "nav.credit": "Credit & Financing",
  "nav.account": "Account",
  "nav.growth": "Growth & Rewards",
  "nav.support": "Support & Help",
  "nav.signin": "Sign in",
  "nav.signout": "Sign Out",
  "nav.register": "Open account",
  "common.deposit": "Deposit",
  "common.withdraw": "Withdraw",
  "common.transfer": "Internal Transfer",
  "common.trade": "Place a Trade",
  "common.viewAll": "View all",
  "common.search": "Search",
  "common.notifications": "Notifications",
  "common.save": "Save changes",
  "common.cancel": "Cancel",
  "common.loading": "Loading…",
  "common.retry": "Try again",
  "common.copy": "Copy",
  "common.copied": "Copied",
  "common.close": "Close",
  "common.all": "All",
  "common.none": "None",
  "common.demo": "Demo",
  "demo.banner": "Demo / Sandbox — no real funds are used",
  "locale.label": "Language",
};

const et: Record<string, string> = {
  "nav.home": "Avaleht",
  "nav.about": "Meist",
  "nav.products": "Tooted",
  "nav.plans": "Plaanid",
  "nav.faq": "KKK",
  "nav.contact": "Kontakt",
  "nav.overview": "Ülevaade",
  "nav.investments": "Portfell ja investeeringud",
  "nav.trading": "Kauplemine ja turud",
  "nav.wallet": "Rahakott ja vahendid",
  "nav.credit": "Krediit ja rahastamine",
  "nav.account": "Konto",
  "nav.growth": "Kasv ja tasud",
  "nav.support": "Tugi ja abi",
  "nav.signin": "Logi sisse",
  "nav.signout": "Logi välja",
  "nav.register": "Ava konto",
  "common.deposit": "Kanista",
  "common.withdraw": "Võta välja",
  "common.transfer": "Sisemine ülekanne",
  "common.trade": "Tee tehing",
  "common.viewAll": "Vaata kõiki",
  "common.search": "Otsi",
  "common.notifications": "Teavitused",
  "common.save": "Salvesta muudatused",
  "common.cancel": "Loobu",
  "common.loading": "Laadimine…",
  "common.retry": "Proovi uuesti",
  "common.copy": "Kopeeri",
  "common.copied": "Kopeeritud",
  "common.close": "Sulge",
  "common.all": "Kõik",
  "common.none": "Puudub",
  "common.demo": "Demo",
  "demo.banner": "Demo / liivakast — päris raha ei kasutata",
  "locale.label": "Keel",
};

const CATALOGS: Record<TranslatedLocale, Record<string, string>> = { en, et };

export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const base = baseLocale(locale);
  const catalog: Record<string, string> = base === "et" ? et : en;
  let value = catalog[key] ?? en[key] ?? key;
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) {
      value = value.replaceAll(`{${name}}`, String(replacement));
    }
  }
  return value;
}

function intlLocale(locale: Locale): string {
  const base = baseLocale(locale);
  if (base === "en") return "en-US";
  if (base === "et") return "et-EE";
  try {
    return Intl.getCanonicalLocales(locale)[0] ?? "en-US";
  } catch {
    return "en-US";
  }
}

export function formatCurrency(cents: number, locale: Locale = DEFAULT_LOCALE, currency = "USD") {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatPercent(value: number, locale: Locale = DEFAULT_LOCALE, digits = 2) {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatDateTime(iso: string | Date, locale: Locale = DEFAULT_LOCALE) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(typeof iso === "string" ? new Date(iso) : iso);
}
