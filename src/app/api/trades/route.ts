import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { listDemoTrades } from "@/lib/demo-trading";

export const runtime = "nodejs";

const NOTE =
  "Demo trades settle automatically. Fields: id, symbol, direction, amountCents, leverage, entryPrice, exitPrice, status, payoutCents, profitCents, openedAt, closedAt.";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const db = await getDb();
    const trades = await listDemoTrades(db, user.id, 100);
    const rows = trades.map((trade) => ({
      id: trade.id,
      symbol: trade.symbol,
      direction: trade.direction,
      amountCents: trade.amountCents,
      leverage: trade.leverage,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      status: trade.status,
      payoutCents: trade.payoutCents,
      profitCents: trade.profitCents,
      openedAt: trade.openedAt,
      closedAt: trade.closedAt,
    }));

    return NextResponse.json({ ok: true, trades: rows, note: NOTE });
  } catch (error) {
    console.error("trades read failed", error);
    return NextResponse.json({ error: "Could not load your trades." }, { status: 500 });
  }
}
