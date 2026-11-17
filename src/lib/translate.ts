import { ISO639_3_TO_1 } from "@/lib/language-code-map";

export const TRANSLATE_MAX_TEXTS = 120;
export const TRANSLATE_MAX_TEXT_LENGTH = 500;
export const TRANSLATE_MAX_BATCH_CHARS = 3500;

/** Splits texts into upstream requests small enough for the query-string limit. */
export function chunkTexts(texts: string[], maxChars = TRANSLATE_MAX_BATCH_CHARS): string[][] {
  const chunks: string[][] = [];
  let chunk: string[] = [];
  let chars = 0;

  for (const text of texts) {
    const cost = text.length + 1; // +1 for the newline delimiter
    if (chunk.length > 0 && chars + cost > maxChars) {
      chunks.push(chunk);
      chunk = [];
      chars = 0;
    }
    chunk.push(text);
    chars += cost;
  }

  if (chunk.length > 0) chunks.push(chunk);
  return chunks;
}

/**
 * Google returns one `[translated, original, ...]` segment per input line.
 * The translated text often carries a trailing newline, which is stripped so
 * it cannot leak into the DOM. Positional fallback keeps counts aligned.
 */
export function parseGoogleTranslation(json: unknown, expected: string[]): string[] {
  const segments = (json as { 0?: unknown } | null | undefined)?.[0];
  if (!Array.isArray(segments)) return [...expected];

  const cleaned = segments.map((segment: unknown) => {
    const value = Array.isArray(segment) ? segment[0] : null;
    const text = typeof value === "string" ? value : "";
    return text.replace(/\r?\n$/, "");
  });

  if (cleaned.length === expected.length) {
    return cleaned.map((value, index) => (value.trim() ? value : (expected[index] ?? "")));
  }

  const lines = cleaned.join("\n").split("\n");
  return expected.map((text, index) => {
    const line = lines[index];
    return line && line.trim() ? line : text;
  });
}

/** Cache key stable for a locale and an ordered list of source strings. */
export function translationCacheKey(target: string, texts: string[]): string {
  return `${target.toLowerCase()}\u0000${texts.join("\u0001")}`;
}

/**
 * Maps a selected locale to a code the upstream provider understands. Many
 * 639-3 codes are returned unchanged by Google, so their 639-1 equivalent is
 * used instead (e.g. `spa` -> `es`).
 */
export function providerTarget(target: string): string {
  const base = target.toLowerCase().split("-")[0] ?? "en";
  return ISO639_3_TO_1[base] ?? base;
}

const LETTER_RE = /\p{L}/u;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const URL_RE = /(?:https?:\/\/|www\.|mailto:|tel:|\/[\w-]+\/)/i;
const NUMERIC_RE = /^[\d\s.,$€£¥%+\-:;/()×°]+$/;

/** True for visible interface text worth sending to the translator. */
export function isTranslatableText(text: string): boolean {
  const value = text.trim();
  if (!value || !LETTER_RE.test(value)) return false;
  if (EMAIL_RE.test(value) || URL_RE.test(value)) return false;
  if (NUMERIC_RE.test(value)) return false;
  return true;
}
