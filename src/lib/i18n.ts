/**
 * Lightweight i18n with a complete English catalogue and Estonian translations
 * for shared navigation and interface strings. Formatting helpers keep locale
 * concerns out of individual pages.
 */
export const LOCALES = ["en", "et"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "fm_locale";

export const LOCALE_LABELS: Record<Locale, string> = { en: "English", et: "Eesti" };

export function isLocale(value: string | null | undefined): value is Locale {
  return Boolean(value && (LOCALES as readonly string[]).includes(value));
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

const CATALOGS: Record<Locale, Record<string, string>> = { en, et };

export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  let value = CATALOGS[locale]?.[key] ?? CATALOGS[DEFAULT_LOCALE][key] ?? key;
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) {
      value = value.replaceAll(`{${name}}`, String(replacement));
    }
  }
  return value;
}

export function formatCurrency(cents: number, locale: Locale = DEFAULT_LOCALE, currency = "USD") {
  return new Intl.NumberFormat(locale === "et" ? "et-EE" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatPercent(value: number, locale: Locale = DEFAULT_LOCALE, digits = 2) {
  return new Intl.NumberFormat(locale === "et" ? "et-EE" : "en-US", {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatDateTime(iso: string | Date, locale: Locale = DEFAULT_LOCALE) {
  return new Intl.DateTimeFormat(locale === "et" ? "et-EE" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(typeof iso === "string" ? new Date(iso) : iso);
}
