import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { KycGateError, requireKycFor } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import {
  assertPlatformOperational,
  PlatformStatusError,
} from "@/lib/platform-status";
import { demoTradeSchema, moneyToCents, parseJson } from "@/lib/validation";
import { DemoTradeError, listDemoTrades, placeDemoTrade } from "@/lib/demo-trading";
import {
  UserControlGateError,
  assertTradingAllowed,
  getUserControls,
} from "@/lib/user-controls";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  try {
    const db = await getDb();
    const trades = await listDemoTrades(db, user.id, 100);
    return NextResponse.json({ ok: true, trades });
  } catch (error) {
    console.error("demo trades read failed", error);
    return NextResponse.json({ error: "Could not load your trades." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`demo:trade:${user.id}`, 30, 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many trades. Please slow down." }, { status: 429 });

  const parsed = await parseJson(request, demoTradeSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    await requireKycFor(db, user.id, "trading");
    assertTradingAllowed(await getUserControls(db, user.id));

    const trade = await placeDemoTrade(db, {
      userId: user.id,
      symbol: parsed.data.symbol,
      direction: parsed.data.direction,
      amountCents: moneyToCents(parsed.data.amount),
      leverage: parsed.data.leverage,
      durationSeconds: parsed.data.durationSeconds,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "trade.opened",
      targetType: "trade",
      targetId: trade.id,
      ip,
      after: { symbol: trade.symbol, direction: trade.direction, amountCents: trade.amountCents },
    });

    await notify(db, {
      userId: user.id,
      type: "trade",
      title: "Trade opened",
      body: `${trade.direction.toUpperCase()} ${trade.symbol} filled at ${trade.entryPrice}. $${(trade.amountCents / 100).toFixed(2)} at ${trade.leverage}x.`,
    });

    return NextResponse.json({ ok: true, trade }, { status: 201 });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    if (error instanceof KycGateError) {
      return NextResponse.json({ error: error.message, code: "kyc_required" }, { status: 403 });
    }
    if (error instanceof UserControlGateError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: 403 });
    }
    if (error instanceof DemoTradeError) {
      const status = error.code === "insufficient_funds" ? 409 : error.code === "invalid" ? 400 : 404;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("trade placement failed", error);
    return NextResponse.json({ error: "Could not place trade." }, { status: 500 });
  }
}
