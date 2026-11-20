import type { Metadata } from "next";
import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { DemoTradePanel } from "@/components/app/demo-trade-panel";
import { ResetDemoButton } from "@/components/app/reset-demo-button";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { demoStats, ensureDemoAccount, getDemoAccount, listDemoTrades, settleExpiredTrades } from "@/lib/demo-trading";
import { INSTRUMENTS } from "@/lib/market";
import { getUserControls } from "@/lib/user-controls";
import { cn, formatMoney, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Demo Trading" };

export default async function DemoTradingPage({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string | string[] }>;
}) {
  const requested = (await searchParams).symbol;
  const rawSymbol = Array.isArray(requested) ? requested[0] : requested;
  const initialSymbol = INSTRUMENTS.find(
    (item) => item.symbol.toUpperCase() === rawSymbol?.toUpperCase(),
  )?.symbol;

  const user = await requireUser("/trade/demo");
  const db = await getDb();
  await settleExpiredTrades(db, user.id);
  const [accountResult, stats, trades, controls] = await Promise.all([
    getDemoAccount(db, user.id),
    demoStats(db, user.id),
    listDemoTrades(db, user.id, 20),
    getUserControls(db, user.id),
  ]);
  const account = accountResult ?? (await ensureDemoAccount(db, user.id));
  const active = trades.filter((t) => t.status === "open");

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="teal" dot>Demo mode — risk free</Badge>
            <Badge tone="neutral">Virtual funds</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Demo trading
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            Practice with a ${formatMoney(10_000_000).replace("$", "")} virtual balance. Trades and payouts are simulated.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ResetDemoButton />
          <ButtonLink href="/trade/markets" variant="secondary" size="md">
            <Icon name="CandlestickChart" size={16} /> Markets
          </ButtonLink>
          <ButtonLink href="/trade/history" variant="outline" size="md">
            <Icon name="History" size={16} /> History
          </ButtonLink>
        </div>
      </div>

      {initialSymbol && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand/25 bg-brand/[0.06] px-4 py-2.5 text-[0.78rem] text-soft">
          <Icon name="Info" size={15} className="text-brand-soft" />
          <span>Asset preselected from your link: <strong className="font-semibold text-white">{initialSymbol}</strong></span>
          <Link href="/trade/demo" className="ml-auto text-[0.74rem] font-semibold text-brand-soft hover:underline">Clear</Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Demo balance" value={formatMoney(account.balanceCents)} sub="Virtual USD" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Total trades" value={String(stats.total)} sub={`${stats.active} active`} icon={<Icon name="BarChart3" size={17} />} />
        <Stat label="Win rate" value={`${stats.winRate}%`} sub={`${stats.wins}W / ${stats.losses}L`} tone="up" icon={<Icon name="TrendingUp" size={17} />} />
        <Stat label="Total P&L" value={`${stats.pnlCents >= 0 ? "+" : "−"}${formatMoney(Math.abs(stats.pnlCents))}`} sub="Closed trades" tone={stats.pnlCents >= 0 ? "up" : "down"} icon={<Icon name="LineChart" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader title="Place demo trade" subtitle="Simulated duration trade" icon={<Icon name="CandlestickChart" size={16} />} />
          <CardBody>
            <DemoTradePanel
              balanceCents={account.balanceCents}
              initialSymbol={initialSymbol}
              tradingPaused={controls.upgradeSignal}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Active & recent trades" subtitle="Expired trades settle automatically" />
          <CardBody className="px-0 pb-0">
            {trades.length === 0 ? (
              <div className="px-5 pb-8 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-line bg-ink-2/70 text-muted">
                  <Icon name="CandlestickChart" size={20} />
                </div>
                <p className="mt-3 text-[0.9rem] font-semibold text-white">No demo trades yet</p>
                <p className="mt-1 text-[0.78rem] text-muted">Place a trade to start building your demo history.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left">
                  <thead>
                    <tr className="border-b border-line/70 text-[0.62rem] uppercase tracking-[0.14em] text-muted">
                      <th className="px-5 py-2.5 font-semibold">Asset</th>
                      <th className="px-3 py-2.5 font-semibold">Side</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Entry</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Exit / P&L</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Opened</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {trades.map((t) => {
                      const pnlPos = t.profitCents >= 0;
                      return (
                        <tr key={t.id} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3">
                            <p className="text-[0.8rem] font-semibold text-white">{t.symbol}</p>
                            <p className="text-[0.66rem] text-muted">{t.assetName}</p>
                          </td>
                          <td className="px-3 py-3">
                            <Badge tone={t.direction === "buy" ? "teal" : "rose"}>{t.direction.toUpperCase()} {t.leverage}x</Badge>
                          </td>
                          <td className="tabular px-3 py-3 text-right text-[0.78rem] font-semibold text-white">{formatMoney(t.amountCents)}</td>
                          <td className="tabular px-3 py-3 text-right text-[0.74rem] text-soft">{Number(t.entryPrice).toLocaleString("en-US", { maximumFractionDigits: 6 })}</td>
                          <td className="px-3 py-3 text-right">
                            <p className="tabular text-[0.74rem] text-soft">{t.exitPrice ? Number(t.exitPrice).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "—"}</p>
                            {t.status !== "open" && (
                              <p className={cn("tabular text-[0.68rem] font-semibold", pnlPos ? "text-teal" : "text-rose")}>
                                {pnlPos ? "+" : "−"}{formatMoney(Math.abs(t.profitCents))}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3"><StatusBadge status={t.status} /></td>
                          <td className="px-5 py-3 text-right text-[0.7rem] text-muted">{timeAgo(t.openedAt)}</td>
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

      <p className="text-[0.68rem] text-muted/70">
        Demo trades are simulated and settle based on indicative demo pricing. No real funds, orders, or market execution are involved.
      </p>
    </div>
  );
}
