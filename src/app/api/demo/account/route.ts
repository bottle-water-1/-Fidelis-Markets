import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { demoStats, settleExpiredTrades } from "@/lib/demo-trading";
import { userCashBalanceCents } from "@/lib/ledger";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  try {
    const db = await getDb();
    await settleExpiredTrades(db, user.id);
    const balanceCents = await userCashBalanceCents(db, user.id);
    const stats = await demoStats(db, user.id);
    return NextResponse.json({
      ok: true,
      account: {
        userId: user.id,
        balanceCents,
        currency: "USD",
        updatedAt: new Date().toISOString(),
      },
      stats,
    });
  } catch (error) {
    console.error("trading account read failed", error);
    return NextResponse.json({ error: "Could not load your trading account." }, { status: 500 });
  }
}
