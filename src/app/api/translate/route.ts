import { NextResponse } from "next/server";
import { z } from "zod";
import { isLocale } from "@/lib/i18n";
import { OFFLINE_LOCALES, offlineTranslation } from "@/lib/offline-catalogues";
import { clientIp } from "@/lib/rate-limit";
import { config } from "@/lib/config";
import {
  chunkTexts,
  parseGoogleTranslation,
  providerTarget,
  translationCacheKey,
  TRANSLATE_MAX_TEXT_LENGTH,
  TRANSLATE_MAX_TEXTS,
} from "@/lib/translate";

export const runtime = "nodejs";

const ENDPOINT = "https://translate.googleapis.com/translate_a/single";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 5000;
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

type CacheEntry = { at: number; value: string };

/** Per-string cache so repeated UI labels hit across pages and sessions. */
const cache = new Map<string, CacheEntry>();
const requests = new Map<string, number[]>();

const bodySchema = z.object({
  target: z.string().min(2).max(35).refine(isLocale, "Unsupported language"),
  texts: z
    .array(z.string().min(1).max(TRANSLATE_MAX_TEXT_LENGTH))
    .min(1)
    .max(TRANSLATE_MAX_TEXTS),
});

function allows(ip: string): boolean {
  const now = Date.now();
  const recent = (requests.get(ip) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    requests.set(ip, recent);
    return false;
  }
  recent.push(now);
  requests.set(ip, recent);
  return true;
}

function readCache(target: string, text: string): string | null {
  const key = translationCacheKey(target, [text]);
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  // Refresh insertion order so the least-recently-used entry is evicted first.
  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

function writeCache(target: string, text: string, value: string): void {
  const key = translationCacheKey(target, [text]);
  cache.delete(key);
  cache.set(key, { at: Date.now(), value });
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

async function translateChunk(texts: string[], target: string): Promise<string[]> {
  const url = new URL(ENDPOINT);
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", "en");
  url.searchParams.set("tl", target);
  url.searchParams.set("dt", "t");
  url.searchParams.set("q", texts.join("\n"));

  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`upstream status ${response.status}`);
  const json: unknown = await response.json();
  return parseGoogleTranslation(json, texts);
}

export async function POST(request: Request) {
  if (!allows(clientIp(request))) {
    return NextResponse.json(
      { ok: false, error: "Too many translation requests. Please try again shortly." },
      { status: 429, headers: { "retry-after": "60" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 },
    );
  }

  const { target, texts } = parsed.data;
  const targetCode = providerTarget(target);
  const offlineLocale = OFFLINE_LOCALES.includes(targetCode) ? targetCode : null;
  const translations: Record<string, string> = {};
  const missing: string[] = [];

  for (const text of texts) {
    if (targetCode === "en") {
      translations[text] = text;
      continue;
    }
    const cached = readCache(target, text);
    if (cached !== null) {
      translations[text] = cached;
      continue;
    }
    const offlineValue = offlineLocale ? offlineTranslation(offlineLocale, text) : undefined;
    if (offlineValue !== undefined) {
      translations[text] = offlineValue;
      writeCache(target, text, offlineValue);
      continue;
    }
    missing.push(text);
  }

  if (missing.length > 0) {
    if (offlineLocale || !config.translationProxyEnabled) {
      // Curated offline locales and live deployments never call the upstream
      // provider. Strings outside the core catalogue keep the English source.
      for (const text of missing) translations[text] = text;
    } else {
      for (const chunk of chunkTexts(missing)) {
        let results: string[];
        try {
          results = await translateChunk(chunk, targetCode);
        } catch {
          // Unsupported languages or upstream outages fall back to English.
          results = [...chunk];
        }
        chunk.forEach((text, index) => {
          const value = results[index] ?? text;
          translations[text] = value;
          writeCache(target, text, value);
        });
      }
    }
  }

  return NextResponse.json({ ok: true, translations });
}
