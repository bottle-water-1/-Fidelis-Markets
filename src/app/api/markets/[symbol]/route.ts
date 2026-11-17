import { NextResponse } from "next/server";
import { candlesFor, getQuote } from "@/lib/market";

export const runtime = "nodejs";

const INTERVAL_MS: Record<string, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
};
const MIN_INTERVAL_MS = 60_000;
const MAX_INTERVAL_MS = 86_400_000;

function parseInterval(raw: string | null): number {
  if (!raw) return INTERVAL_MS["1m"]!;
  const token = raw.trim().toLowerCase();
  if (INTERVAL_MS[token]) return INTERVAL_MS[token]!;
  const numeric = Number(token);
  if (!Number.isFinite(numeric) || numeric < MIN_INTERVAL_MS) return INTERVAL_MS["1m"]!;
  return Math.min(Math.floor(numeric), MAX_INTERVAL_MS);
}

function parseCount(raw: string | null): number {
  const numeric = Number(raw ?? 60);
  if (!Number.isFinite(numeric) || numeric < 1) return 60;
  return Math.min(Math.floor(numeric), 500);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ symbol: string }> },
) {
  const { symbol: rawSymbol } = await context.params;
  // Accept both canonical symbols (BTC) and standard pair notation (BTC/USD).
  // Depending on the router, the slash may arrive encoded (%2F) or decoded;
  // normalise both. The catalogue is keyed by base symbol only.
  let decoded = rawSymbol;
  try {
    decoded = decodeURIComponent(rawSymbol);
  } catch {
    // Leave the raw value untouched if it contains a stray percent sign.
  }
  const symbol = decoded.split("/")[0]!.trim();
  const quote = getQuote(symbol);
  if (!quote) return NextResponse.json({ error: "Unknown symbol." }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const count = parseCount(searchParams.get("count"));
  const intervalMs = parseInterval(searchParams.get("interval"));

  return NextResponse.json({
    ok: true,
    quote,
    candles: candlesFor(quote.symbol, count, intervalMs),
  });
}
