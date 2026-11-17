import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatCurrency,
  formatDateTime,
  isLocale,
  LOCALE_LABELS,
  LOCALES,
  translate,
} from "@/lib/i18n";
import {
  ALL_LANGUAGE_COUNT,
  ALL_LOCALES,
  englishLabel,
  isKnownLanguage,
  languagesMatching,
  nativeLabel,
} from "@/lib/languages";
import {
  OFFLINE_KEYS,
  OFFLINE_LOCALES,
  offlineTranslation,
} from "@/lib/offline-catalogues";
import {
  chunkTexts,
  isTranslatableText,
  parseGoogleTranslation,
  providerTarget,
  translationCacheKey,
} from "@/lib/translate";

test("offers a broad ISO 639-1 language list with native labels", () => {
  assert.ok(LOCALES.length > 150);
  for (const code of LOCALES) {
    assert.ok(LOCALE_LABELS[code], `missing native label for ${code}`);
    assert.ok(LOCALE_LABELS[code].trim().length > 0);
  }
  for (const code of ["en", "et", "es", "fr", "de", "zh", "ar", "hi", "sw", "yo"]) {
    assert.ok(isLocale(code));
  }
  assert.equal(isLocale("not-a-locale"), false);
  assert.equal(isLocale(""), false);
});

test("accepts ISO 639-3 codes and regional BCP 47 tags", () => {
  for (const code of ["spa", "deu", "fra", "zho", "haw", "ceb", "en-US", "pt-BR", "zh-Hant"]) {
    assert.ok(isLocale(code), `expected ${code} to be a valid locale`);
  }
  assert.equal(isLocale("a"), false);
  assert.equal(isLocale("toolongcode"), false);
});

test("uses translated catalogues where available and falls back to English", () => {
  assert.equal(translate("en", "nav.home"), "Home");
  assert.equal(translate("et", "nav.home"), "Avaleht");
  assert.equal(translate("es", "nav.home"), "Home");
  assert.equal(translate("pt-BR", "nav.home"), "Home");
});

test("formats numbers and dates using the selected locale", () => {
  assert.match(formatCurrency(123456, "de"), /1\.234,56/);
  assert.match(formatCurrency(123456, "en"), /1,234\.56/);
  assert.doesNotThrow(() => formatDateTime("2026-01-15T10:30:00Z", "ja"));
  assert.doesNotThrow(() => formatCurrency(1000, "not-a-locale"));
});

test("combines every ISO 639-1 and ISO 639-3 language", () => {
  assert.ok(ALL_LANGUAGE_COUNT > 7900, `expected full registry, got ${ALL_LANGUAGE_COUNT}`);
  assert.ok(ALL_LOCALES.includes("en"));
  assert.ok(ALL_LOCALES.includes("spa"));
  assert.ok(isKnownLanguage("deu"));
  assert.equal(isKnownLanguage("zzz"), false);
  assert.equal(nativeLabel("de"), "Deutsch");
  assert.match(englishLabel("spa"), /spanish/i);
});

test("shows 639-1 by default and searches the full registry on demand", () => {
  const defaults = languagesMatching("");
  assert.ok(defaults.length > 150 && defaults.length < 200);
  assert.ok(defaults.every((entry) => entry.standard === "639-1"));

  assert.ok(languagesMatching("spanish").some((entry) => entry.code === "spa"));
  assert.ok(languagesMatching("deu").some((entry) => entry.code === "deu"));
  assert.ok(languagesMatching("ghotuo").some((entry) => entry.code === "aaa"));
  assert.equal(languagesMatching("zzz").length, 0);
});

test("chunks upstream requests and parses newline-batched responses", () => {
  const chunks = chunkTexts(["one", "two", "three", "four"], 8);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.flat().length, 4);

  const response = [
    [
      ["hola mundo\n", "Hello world", null, null, 3],
      ["Notificaciones", "Notifications", null, null, 3],
    ],
    null,
    "en",
  ];
  assert.deepEqual(parseGoogleTranslation(response, ["Hello world", "Notifications"]), [
    "hola mundo",
    "Notificaciones",
  ]);
  assert.deepEqual(parseGoogleTranslation(null, ["Hello"]), ["Hello"]);
});

test("normalises locales and skips non-interface text", () => {
  assert.equal(providerTarget("spa"), "es");
  assert.equal(providerTarget("deu"), "de");
  assert.equal(providerTarget("en-US"), "en");
  assert.equal(providerTarget("haw"), "haw");
  assert.notEqual(translationCacheKey("es", ["Hello"]), translationCacheKey("de", ["Hello"]));

  assert.equal(isTranslatableText("Place a Trade"), true);
  assert.equal(isTranslatableText("$1,234.56"), false);
  assert.equal(isTranslatableText("user@example.com"), false);
  assert.equal(isTranslatableText("https://example.com"), false);
  assert.equal(isTranslatableText("  "), false);
});

test("provides curated offline catalogues for unsupported languages", () => {
  assert.equal(OFFLINE_KEYS.length, 80);
  assert.equal(OFFLINE_LOCALES.length, 10);
  assert.equal(offlineTranslation("nn", "Home"), "Heim");
  assert.equal(offlineTranslation("rm", "Status"), "Status");
  assert.equal(offlineTranslation("nn", "Not a catalogue string"), undefined);
  assert.equal(offlineTranslation("zz", "Home"), undefined);
  for (const locale of OFFLINE_LOCALES) {
    assert.notEqual(offlineTranslation(locale, "Home"), "Home", `no Home for ${locale}`);
  }
});
