import { NextResponse } from "next/server";
import { getQuotes } from "@/lib/market";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbols = searchParams.get("symbols");
  const list = symbols ? symbols.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  const quotes = getQuotes(list);
  return NextResponse.json({ ok: true, quotes, at: new Date().toISOString() });
}
