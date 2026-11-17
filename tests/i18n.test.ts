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
