import type { Metadata } from "next";
import { desc, eq, sql } from "drizzle-orm";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { demoAccounts, demoTrades, userProfiles, users } from "@/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { can } from "@/lib/rbac";
import { formatDateTime, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Demo Trades" };

export default async function AdminTradesPage() {
  const staff = await requireStaff();
  const db = await getDb();
  const canView = can(staff.role, "trading.manage") || can(staff.role, "users.read") || staff.role === "super_admin";

  const totals = await db
    .select({
      totalTrades: sql<number>`count(*)::int`,
      openTrades: sql<number>`count(*) filter (where ${demoTrades.status} = 'open')::int`,
      closedTrades: sql<number>`count(*) filter (where ${demoTrades.status} <> 'open')::int`,
      volume: sql<string | number>`coalesce(sum(${demoTrades.amountCents}), 0)`,
      pnl: sql<string | number>`coalesce(sum(case when ${demoTrades.status} <> 'open' then ${demoTrades.profitCents} else 0 end), 0)`,
      demoUsers: sql<number>`count(distinct ${demoAccounts.userId})::int`,
    })
    .from(demoTrades)
    .fullJoin(demoAccounts, eq(demoAccounts.userId, demoTrades.userId));

  const stats = {
    totalTrades: Number(totals[0]?.totalTrades ?? 0),
    openTrades: Number(totals[0]?.openTrades ?? 0),
    closedTrades: Number(totals[0]?.closedTrades ?? 0),
    volumeCents: Number(totals[0]?.volume ?? 0),
    pnlCents: Number(totals[0]?.pnl ?? 0),
    demoUsers: Number(totals[0]?.demoUsers ?? 0),
  };

  const recent = await db
    .select({
      id: demoTrades.id,
      symbol: demoTrades.symbol,
      assetName: demoTrades.assetName,
      direction: demoTrades.direction,
      amountCents: demoTrades.amountCents,
      leverage: demoTrades.leverage,
      entryPrice: demoTrades.entryPrice,
      exitPrice: demoTrades.exitPrice,
      status: demoTrades.status,
      profitCents: demoTrades.profitCents,
      openedAt: demoTrades.openedAt,
      closedAt: demoTrades.closedAt,
      userEmail: users.email,
      displayName: userProfiles.displayName,
      firstName: userProfiles.firstName,
      lastName: userProfiles.lastName,
    })
    .from(demoTrades)
    .leftJoin(users, eq(users.id, demoTrades.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, demoTrades.userId))
    .orderBy(desc(demoTrades.openedAt))
    .limit(50);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Trading oversight</Badge>
          <Badge tone="neutral">Demo environment</Badge>
          {!canView && <Badge tone="rose">Limited access</Badge>}
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
          Demo trades
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Monitor simulated demo trading activity, volumes, and outcomes across client accounts.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Demo traders" value={String(stats.demoUsers)} icon={<Icon name="Users" size={17} />} />
        <Stat label="Total trades" value={String(stats.totalTrades)} sub={`${stats.openTrades} open / ${stats.closedTrades} closed`} icon={<Icon name="CandlestickChart" size={17} />} />
        <Stat label="Trade volume" value={formatMoney(stats.volumeCents)} sub="Total simulated stake" icon={<Icon name="BarChart3" size={17} />} />
        <Stat label="Open trades" value={String(stats.openTrades)} tone="gold" icon={<Icon name="Clock" size={17} />} />
        <Stat label="Closed trades" value={String(stats.closedTrades)} tone="up" icon={<Icon name="CheckCircle2" size={17} />} />
        <Stat label="Net P&L (closed)" value={`${stats.pnlCents >= 0 ? "+" : "−"}${formatMoney(Math.abs(stats.pnlCents))}`} tone={stats.pnlCents >= 0 ? "up" : "down"} icon={<Icon name="LineChart" size={17} />} />
      </div>

      <Card>
        <CardHeader title="Recent demo trades" subtitle="Latest 50 trades across all users" />
        <CardBody className="px-0 pb-0">
          {recent.length === 0 ? (
            <div className="px-5 pb-10 text-center text-[0.82rem] text-muted">No demo trades recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                    <th className="px-5 py-2.5 font-semibold">Opened</th>
                    <th className="px-3 py-2.5 font-semibold">User</th>
                    <th className="px-3 py-2.5 font-semibold">Instrument</th>
                    <th className="px-3 py-2.5 font-semibold">Side</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Entry / Exit</th>
                    <th className="px-3 py-2.5 text-right font-semibold">P&L</th>
                    <th className="px-5 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {recent.map((t) => {
                    const pnl = Number(t.profitCents);
                    const pnlPos = pnl >= 0;
                    const name = t.displayName || [t.firstName, t.lastName].filter(Boolean).join(" ") || t.userEmail || "—";
                    return (
                      <tr key={t.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3 text-[0.72rem] text-muted">
                          {formatDateTime(t.openedAt)}
                          {t.closedAt ? <div className="text-[0.62rem]">Closed {formatDateTime(t.closedAt)}</div> : null}
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-[0.78rem] font-semibold text-white">{name}</p>
                          <p className="text-[0.66rem] text-muted">{t.userEmail ?? "—"}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-[0.8rem] font-semibold text-white">{t.symbol}</p>
                          <p className="text-[0.66rem] text-muted">{t.assetName}</p>
                        </td>
                        <td className="px-3 py-3"><Badge tone={t.direction === "buy" ? "teal" : "rose"}>{String(t.direction).toUpperCase()} {t.leverage}x</Badge></td>
                        <td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-white">{formatMoney(Number(t.amountCents))}</td>
                        <td className="px-3 py-3 text-right">
                          <p className="tabular text-[0.72rem] text-soft">{Number(t.entryPrice).toLocaleString("en-US", { maximumFractionDigits: 6 })}</p>
                          <p className="tabular text-[0.66rem] text-muted">{t.exitPrice ? Number(t.exitPrice).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "—"}</p>
                        </td>
                        <td className={`tabular px-3 py-3 text-right text-[0.78rem] font-semibold ${t.status === "open" ? "text-muted" : pnlPos ? "text-teal" : "text-rose"}`}>
                          {t.status === "open" ? "—" : `${pnlPos ? "+" : "−"}${formatMoney(Math.abs(pnl))}`}
                        </td>
                        <td className="px-5 py-3"><StatusBadge status={t.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
