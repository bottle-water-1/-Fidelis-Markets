import { NextResponse } from "next/server";
import { inArray, sql } from "drizzle-orm";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { listAllDemoTrades } from "@/lib/demo-trading";
import { recordAudit } from "@/lib/audit";
import { users } from "@/db/schema";

export const runtime = "nodejs";

type TradeStatsRow = {
  total: string | number;
  active: string | number;
  wins: string | number;
  losses: string | number;
  closed: string | number;
  volume: string | number;
  pnl: string | number;
  accounts: string | number;
};

export async function GET(request: Request) {
  const guard = await guardApi("trading.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const limit = intParam(new URL(request.url).searchParams.get("limit"), 50, 200);

    const [rows] = await queryRows<TradeStatsRow>(db, sql`
      select
        (select count(*)::int from demo_trades) as total,
        (select count(*)::int from demo_trades where status = 'open') as active,
        (select count(*)::int from demo_trades where status = 'won') as wins,
        (select count(*)::int from demo_trades where status = 'lost') as losses,
        (select count(*)::int from demo_trades where status = 'closed') as closed,
        (select coalesce(sum(amount_cents), 0) from demo_trades) as volume,
        (select coalesce(sum(profit_cents), 0) from demo_trades) as pnl,
        (select count(*)::int from demo_accounts) as accounts
    `);

    const total = Number(rows?.total ?? 0);
    const wins = Number(rows?.wins ?? 0);
    const losses = Number(rows?.losses ?? 0);
    const settled = wins + losses + Number(rows?.closed ?? 0);

    const stats = {
      total,
      active: Number(rows?.active ?? 0),
      wins,
      losses,
      pnlCents: Number(rows?.pnl ?? 0),
      tradeVolumeCents: Number(rows?.volume ?? 0),
      winRate: settled > 0 ? Math.round((wins / settled) * 100) : 0,
      demoAccounts: Number(rows?.accounts ?? 0),
    };

    const recentTrades = await listAllDemoTrades(db, limit);
    const userIds = [...new Set(recentTrades.map((trade) => trade.userId))];
    const emailRows = userIds.length
      ? await db
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(inArray(users.id, userIds))
      : [];
    const emails = new Map(emailRows.map((row) => [row.id, row.email]));
    const trades = recentTrades.map((trade) => ({
      ...trade,
      userEmail: emails.get(trade.userId) ?? null,
    }));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.trading_overview_viewed",
      targetType: "demo_trade",
      ip,
      after: { limit, tradeCount: trades.length },
    });

    return NextResponse.json({ ok: true, stats, recentTrades: trades, limit });
  } catch (error) {
    return apiError(error);
  }
}
