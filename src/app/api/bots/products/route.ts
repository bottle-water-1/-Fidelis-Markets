import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listBotProducts } from "@/lib/bots";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") as "bot" | "signal" | null;
  const db = await getDb();
  const products = await listBotProducts(db, kind ?? undefined);
  return NextResponse.json({ ok: true, products });
}
