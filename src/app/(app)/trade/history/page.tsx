import type { Metadata } from "next";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { demoStats, listDemoTrades, settleExpiredTrades } from "@/lib/demo-trading";
import { cn, formatMoney, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Trading History" };

export default async function TradingHistoryPage() {
  const user = await requireUser("/trade/history");
  const db = await getDb();
  await settleExpiredTrades(db, user.id);
  const stats = await demoStats(db, user.id);
  const trades = await listDemoTrades(db, user.id, 100);
  const closed = trades.filter((t) => t.status !== "open");

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Demo trading</Badge>
            <Badge tone="neutral">{trades.length} trades</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Trading history
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">All demo trades, outcomes, and P&L.</p>
        </div>
        <ButtonLink href="/trade/demo" size="md">
          <Icon name="CandlestickChart" size={16} /> Demo trading
        </ButtonLink>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total trades" value={String(stats.total)} icon={<Icon name="BarChart3" size={17} />} />
        <Stat label="Wins" value={String(stats.wins)} tone="up" icon={<Icon name="TrendingUp" size={17} />} />
        <Stat label="Losses" value={String(stats.losses)} tone="down" icon={<Icon name="TrendingDown" size={17} />} />
        <Stat label="Net P&L" value={`${stats.pnlCents >= 0 ? "+" : "−"}${formatMoney(Math.abs(stats.pnlCents))}`} tone={stats.pnlCents >= 0 ? "up" : "down"} icon={<Icon name="LineChart" size={17} />} />
      </div>

      <Card>
        <CardHeader title="All trades" subtitle="Open trades settle automatically when their duration expires" />
        <CardBody className="px-0 pb-0">
          {trades.length === 0 ? (
            <div className="px-5 pb-10 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-line bg-ink-2/70 text-muted">
                <Icon name="History" size={20} />
              </div>
              <p className="mt-3 text-[0.9rem] font-semibold text-white">No trading history</p>
              <p className="mt-1 text-[0.78rem] text-muted">Place a demo trade to see it recorded here.</p>
              <div className="mt-4 flex justify-center"><ButtonLink href="/trade/demo" size="sm">Start demo trading</ButtonLink></div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                    <th className="px-5 py-2.5 font-semibold">Opened</th>
                    <th className="px-3 py-2.5 font-semibold">Instrument</th>
                    <th className="px-3 py-2.5 font-semibold">Side</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Entry</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Exit</th>
                    <th className="px-3 py-2.5 text-right font-semibold">P&L</th>
                    <th className="px-5 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {trades.map((t) => {
                    const pnlPos = t.profitCents >= 0;
                    return (
                      <tr key={t.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3 text-[0.72rem] text-muted">{formatDateTime(t.openedAt)}</td>
                        <td className="px-3 py-3">
                          <p className="text-[0.8rem] font-semibold text-white">{t.symbol}</p>
                          <p className="text-[0.66rem] text-muted">{t.assetName}</p>
                        </td>
                        <td className="px-3 py-3"><Badge tone={t.direction === "buy" ? "teal" : "rose"}>{t.direction.toUpperCase()} {t.leverage}x</Badge></td>
                        <td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-white">{formatMoney(t.amountCents)}</td>
                        <td className="tabular px-3 py-3 text-right text-[0.74rem] text-soft">{Number(t.entryPrice).toLocaleString("en-US", { maximumFractionDigits: 6 })}</td>
                        <td className="tabular px-3 py-3 text-right text-[0.74rem] text-soft">{t.exitPrice ? Number(t.exitPrice).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "—"}</td>
                        <td className={cn("tabular px-3 py-3 text-right text-[0.78rem] font-semibold", t.status === "open" ? "text-muted" : pnlPos ? "text-teal" : "text-rose")}>
                          {t.status === "open" ? "—" : `${pnlPos ? "+" : "−"}${formatMoney(Math.abs(t.profitCents))}`}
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
