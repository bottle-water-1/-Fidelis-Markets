"use client";

import { isTranslatableText, TRANSLATE_MAX_TEXTS } from "@/lib/translate";

// Bumped when the offline catalogues shipped so stale English fallbacks for
// those locales are not replayed from an earlier browser cache.
const CACHE_KEY = "fm_translate_cache_v2";
const SCAN_DEBOUNCE_MS = 150;
const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "CODE",
  "PRE",
  "SVG",
  "NOSCRIPT",
  "TEXTAREA",
]);
const TRANSLATED_ATTRIBUTES = ["placeholder", "title"] as const;

type Cache = Record<string, Record<string, string>>;

let cache: Cache = {};
let currentTarget = "en";
let initialized = false;
let observer: MutationObserver | null = null;
let scanTimer: ReturnType<typeof setTimeout> | null = null;

/** Original English values for everything we have touched. */
const originals = new WeakMap<Text | Attr, string>();
/** Strong references for restoration (WeakMap is not iterable). */
const tracked = new Set<Text | Attr>();
/** Text nodes we changed ourselves, so the observer does not re-scan them. */
const selfMutations = new Set<Text>();

function setText(node: Text, value: string): void {
  if (node.nodeValue === value) return;
  selfMutations.add(node);
  node.nodeValue = value;
}

function loadCache(): void {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) cache = parsed as Cache;
  } catch {
    cache = {};
  }
}

function saveCache(): void {
  try {
    const serialized = JSON.stringify(cache);
    // Stay well inside the usual 5 MB localStorage quota.
    if (serialized.length > 1_500_000) cache = {};
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* private mode or quota: translation still works for this session */
  }
}

function isSkippedElement(element: Element | null): boolean {
  let node = element;
  while (node) {
    if (SKIP_TAGS.has(node.tagName)) return true;
    if (node.hasAttribute("data-no-translate")) return true;
    const editable = node.getAttribute("contenteditable");
    if (editable === "" || editable === "true") return true;
    node = node.parentElement;
  }
  return false;
}

function shouldTranslate(text: string, element: Element | null): boolean {
  return Boolean(element) && isTranslatableText(text) && !isSkippedElement(element);
}

function restoreOriginals(): void {
  for (const item of tracked) {
    const connected = item instanceof Text ? item.isConnected : item.ownerElement?.isConnected;
    if (!connected) {
      tracked.delete(item);
      continue;
    }
    const original = originals.get(item);
    if (original === undefined) continue;
    if (item instanceof Text) setText(item, original);
    else if (item instanceof Attr && item.value !== original) item.value = original;
  }
}

function collectTextNodes(root: Node): Text[] {
  const result: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current: Node | null = walker.nextNode();

  while (current) {
    const node = current as Text;
    const text = node.nodeValue ?? "";
    if (shouldTranslate(text, node.parentElement)) {
      if (!originals.has(node)) {
        originals.set(node, text);
        tracked.add(node);
      }
      result.push(node);
    }
    current = walker.nextNode();
  }

  return result;
}

function collectAttributes(root: ParentNode): Attr[] {
  const result: Attr[] = [];
  for (const name of TRANSLATED_ATTRIBUTES) {
    for (const element of root.querySelectorAll(`[${name}]`)) {
      if (isSkippedElement(element)) continue;
      const attribute = element.getAttributeNode(name);
      if (!attribute || !isTranslatableText(attribute.value)) continue;
      if (!originals.has(attribute)) {
        originals.set(attribute, attribute.value);
        tracked.add(attribute);
      }
      result.push(attribute);
    }
  }
  return result;
}

function collect(root: ParentNode): (Text | Attr)[] {
  return [...collectTextNodes(root), ...collectAttributes(root)];
}

function applyToTracked(source: string, translated: string): void {
  for (const item of tracked) {
    if (originals.get(item) !== source) continue;
    if (item instanceof Text && item.isConnected) setText(item, translated);
    else if (item instanceof Attr && item.ownerElement?.isConnected && item.value !== translated) {
      item.value = translated;
    }
  }
}

function translateItems(items: (Text | Attr)[], target: string): void {
  const missing = new Set<string>();

  for (const item of items) {
    const original = originals.get(item);
    if (!original) continue;
    const translated = cache[target]?.[original];
    if (translated !== undefined) {
      const current = item instanceof Text ? item.nodeValue : item.value;
      if (current !== translated) {
        if (item instanceof Text) setText(item, translated);
        else item.value = translated;
      }
    } else {
      missing.add(original);
    }
  }

  if (missing.size > 0) void fetchTranslations(target, [...missing]);
}

async function fetchTranslations(target: string, sources: string[]): Promise<void> {
  const chunks: string[][] = [];
  for (let index = 0; index < sources.length; index += TRANSLATE_MAX_TEXTS) {
    chunks.push(sources.slice(index, index + TRANSLATE_MAX_TEXTS));
  }

  for (const chunk of chunks) {
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, texts: chunk }),
        credentials: "same-origin",
      });
      if (!response.ok) continue;

      const data = (await response.json()) as {
        ok?: boolean;
        translations?: Record<string, string>;
      };
      if (!data.ok || !data.translations) continue;

      cache[target] ??= {};
      for (const [source, translation] of Object.entries(data.translations)) {
        cache[target][source] = translation;
        if (currentTarget === target) applyToTracked(source, translation);
      }
      saveCache();
    } catch {
      // Network failure keeps the English source visible.
    }
  }
}

function scanNewItems(): void {
  if (currentTarget === "en") {
    collect(document.body);
    return;
  }
  translateItems(collect(document.body), currentTarget);
}

function scheduleScan(): void {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    scanTimer = null;
    scanNewItems();
  }, SCAN_DEBOUNCE_MS);
}

/** Sets up caching and observation. Safe to call more than once. */
export function initTranslator(): void {
  if (initialized) return;
  initialized = true;
  loadCache();
  if (typeof MutationObserver !== "undefined") {
    observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          const target = record.target;
          if (target instanceof Text && selfMutations.has(target)) {
            selfMutations.delete(target);
            continue;
          }
        }
        scheduleScan();
        return;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}

/** Applies a locale to the whole document, restoring English source text first. */
export function applyLocale(target: string): void {
  currentTarget = target;
  document.documentElement.lang = target;
  restoreOriginals();
  if (target === "en") return;
  translateItems(collect(document.body), target);
}
