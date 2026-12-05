import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_THEME,
  isTheme,
  THEME_STORAGE_KEY,
  themeBootstrapScript,
} from "@/lib/theme";

test("theme validation only accepts dark and light", () => {
  assert.equal(isTheme("dark"), true);
  assert.equal(isTheme("light"), true);
  assert.equal(isTheme("system"), false);
  assert.equal(isTheme(null), false);
});

test("bootstrap script reads the stored preference and defaults to dark", () => {
  assert.ok(themeBootstrapScript.includes(THEME_STORAGE_KEY));
  assert.ok(themeBootstrapScript.includes(`'${DEFAULT_THEME}'`));
  assert.ok(themeBootstrapScript.includes("dataset.theme"));
});
