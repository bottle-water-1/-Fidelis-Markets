import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { listDemoTrades } from "@/lib/demo-trading";

export const runtime = "nodejs";

const NOTE =
  "Demo orders are open demo trades. Fields: id, symbol, direction, amountCents, leverage, entryPrice, status, openedAt, expiresAt.";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const db = await getDb();
    const trades = await listDemoTrades(db, user.id, 100);
    const orders = trades
      .filter((trade) => trade.status === "open")
      .map((trade) => ({
        id: trade.id,
        symbol: trade.symbol,
        direction: trade.direction,
        amountCents: trade.amountCents,
        leverage: trade.leverage,
        entryPrice: trade.entryPrice,
        status: "open" as const,
        openedAt: trade.openedAt,
        expiresAt: trade.expiresAt,
      }));

    return NextResponse.json({ ok: true, orders, note: NOTE });
  } catch (error) {
    console.error("orders read failed", error);
    return NextResponse.json({ error: "Could not load your orders." }, { status: 500 });
  }
}
