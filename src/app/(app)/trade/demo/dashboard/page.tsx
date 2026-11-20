import type { Metadata } from "next";
import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { AreaChart, DonutChart } from "@/components/ui/chart";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Table, TableScroll, Td, Th } from "@/components/ui/table";
import { DemoTradeCountdown } from "@/components/app/demo-trade-countdown";
import { DemoTradePanel } from "@/components/app/demo-trade-panel";
import { ResetDemoButton } from "@/components/app/reset-demo-button";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { demoStats, ensureDemoAccount, getDemoAccount, listDemoTrades, settleExpiredTrades } from "@/lib/demo-trading";
import { formatQuotePrice, getQuotes } from "@/lib/market";
import { getUserControls } from "@/lib/user-controls";
import { cn, formatDate, formatMoney, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Demo Dashboard" };

const OUTCOME_COLORS = {
  wins: "#22d3a7",
  losses: "#ff5c7a",
  flat: "#8b9bb4",
  open: "#4f8cff",
} as const;

export default async function DemoDashboardPage() {
  const user = await requireUser("/trade/demo/dashboard");
  const db = await getDb();
  await settleExpiredTrades(db, user.id);

  const [account, stats, trades, controls] = await Promise.all([
    getDemoAccount(db, user.id).then((value) => value ?? ensureDemoAccount(db, user.id)),
    demoStats(db, user.id),
    listDemoTrades(db, user.id, 100),
    getUserControls(db, user.id),
  ]);

  const open = trades.filter((trade) => trade.status === "open");
  const closed = trades.filter((trade) => trade.status !== "open");
  const recent = closed.slice(0, 6);

  let running = 0;
  const curveTrades = closed.slice(0, 24).reverse();
  const curve = curveTrades.map((trade) => {
    running += trade.profitCents;
    return running / 100;
  });
  const chartValues = curve.length > 1 ? curve : [0, 0];
  const chartPoints = curveTrades.length
    ? [
        { label: formatDate(curveTrades[0].openedAt), value: curve[0] ?? 0 },
        { label: formatDate(curveTrades[curveTrades.length - 1].openedAt), value: curve[curve.length - 1] ?? 0 },
      ]
    : undefined;

  const outcome = [
    { label: "Wins", value: stats.wins, color: OUTCOME_COLORS.wins },
    { label: "Losses", value: stats.losses, color: OUTCOME_COLORS.losses },
    { label: "Breakeven", value: Math.max(0, closed.length - stats.wins - stats.losses), color: OUTCOME_COLORS.flat },
    { label: "Open", value: stats.active, color: OUTCOME_COLORS.open },
  ].filter((segment) => segment.value > 0);

  const quotes = getQuotes(["BTC", "ETH", "SOL", "EURUSD", "GBPUSD", "AAPL", "TSLA", "XAUUSD"]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="teal" dot>Demo mode — simulated funds</Badge>
            <Badge tone="neutral">Virtual balance</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Demo trading dashboard
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            Track positions, review simulated results and explore indicative prices in one workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ResetDemoButton />
          <ButtonLink href="/trade/demo" size="md">
            <Icon name="CandlestickChart" size={16} /> New demo trade
          </ButtonLink>
          <ButtonLink href="/trade/history" variant="outline" size="md">
            <Icon name="History" size={16} /> Trade history
          </ButtonLink>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Demo balance" value={formatMoney(account.balanceCents)} sub="Virtual USD" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Open positions" value={String(stats.active)} sub={`${stats.total} trades all time`} icon={<Icon name="Radio" size={17} />} tone={stats.active > 0 ? "gold" : undefined} />
        <Stat label="Win rate" value={`${stats.winRate}%`} sub={`${stats.wins}W / ${stats.losses}L`} tone="up" icon={<Icon name="TrendingUp" size={17} />} />
        <Stat label="Total P&L" value={`${stats.pnlCents >= 0 ? "+" : "−"}${formatMoney(Math.abs(stats.pnlCents))}`} sub="Closed trades" tone={stats.pnlCents >= 0 ? "up" : "down"} icon={<Icon name="LineChart" size={17} />} />
        <Stat label="Avg. result" value={`${stats.wins + stats.losses ? formatMoney(Math.round(Math.abs(stats.pnlCents) / (stats.wins + stats.losses))) : formatMoney(0)}`} sub="Per closed outcome" icon={<Icon name="BarChart3" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Cumulative P&L"
              subtitle="Running realised result from closed demo trades"
              action={<Badge tone={stats.pnlCents >= 0 ? "teal" : "rose"} dot>{stats.winRate}% win rate</Badge>}
              icon={<Icon name="LineChart" size={16} />}
            />
            <CardBody className="pb-4">
              <div className="mb-2 flex flex-wrap items-baseline gap-3">
                <p className={cn("tabular font-display text-[1.9rem] font-extrabold", stats.pnlCents >= 0 ? "text-teal" : "text-rose")}>
                  {stats.pnlCents >= 0 ? "+" : "−"}{formatMoney(Math.abs(stats.pnlCents))}
                </p>
                <span className="text-[0.72rem] text-muted">
                  {closed.length} settled · {open.length} active · all time
                </span>
              </div>
              <AreaChart
                values={chartValues}
                label="Cumulative realised profit and loss from closed demo trades"
                tone={stats.pnlCents >= 0 ? "teal" : "rose"}
                height={210}
                points={chartPoints}
              />
              <p className="mt-2 text-[0.66rem] text-muted/70">
                Illustrative results from simulated pricing. Past performance is not a reliable indicator of future results.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Open positions"
              subtitle="Live countdowns — expired trades settle automatically"
              action={<Link href="/trade/history" className="inline-flex items-center gap-1 text-[0.76rem] font-semibold text-brand-soft hover:underline">History <Icon name="ArrowRight" size={13} /></Link>}
              icon={<Icon name="Radio" size={16} />}
            />
            <CardBody className="px-0 pb-0">
              {open.length === 0 ? (
                <EmptyState
                  icon="Radio"
                  title="No open positions"
                  description="Place a demo trade to see a live countdown here."
                  action={{ label: "Open demo trade", href: "/trade/demo" }}
                />
              ) : (
                <TableScroll label="Open demo positions" className="rounded-none border-0">
                  <Table>
                    <thead>
                      <tr>
                        <Th>Asset</Th>
                        <Th>Side</Th>
                        <Th>Amount</Th>
                        <Th>Entry</Th>
                        <Th>Time left</Th>
                        <Th>Opened</Th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {open.map((trade) => (
                        <tr key={trade.id} className="hover:bg-white/[0.02]">
                          <Td>
                            <p className="font-semibold text-white">{trade.symbol}</p>
                            <p className="text-[0.66rem] text-muted">{trade.assetName}</p>
                          </Td>
                          <Td>
                            <Badge tone={trade.direction === "buy" ? "teal" : "rose"}>
                              {trade.direction.toUpperCase()} {trade.leverage}x
                            </Badge>
                          </Td>
                          <Td className="tabular">{formatMoney(trade.amountCents)}</Td>
                          <Td className="tabular text-soft">{Number(trade.entryPrice).toLocaleString("en-US", { maximumFractionDigits: 6 })}</Td>
                          <Td><DemoTradeCountdown expiresAt={trade.expiresAt} /></Td>
                          <Td className="text-[0.7rem] text-muted">{timeAgo(trade.openedAt)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </TableScroll>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Recent results"
              subtitle="Most recently settled demo trades"
              action={<Link href="/trade/history" className="inline-flex items-center gap-1 text-[0.76rem] font-semibold text-brand-soft hover:underline">View all <Icon name="ArrowRight" size={13} /></Link>}
              icon={<Icon name="History" size={16} />}
            />
            <CardBody className="px-0 pb-0">
              {recent.length === 0 ? (
                <EmptyState
                  icon="History"
                  title="No settled results yet"
                  description="Trade outcomes will appear here once a position reaches its duration."
                />
              ) : (
                <TableScroll label="Recent demo results" className="rounded-none border-0">
                  <Table>
                    <thead>
                      <tr>
                        <Th>Asset</Th>
                        <Th>Side</Th>
                        <Th>Amount</Th>
                        <Th>Exit</Th>
                        <Th>Status</Th>
                        <Th>P&amp;L</Th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {recent.map((trade) => (
                        <tr key={trade.id} className="hover:bg-white/[0.02]">
                          <Td>
                            <p className="font-semibold text-white">{trade.symbol}</p>
                            <p className="text-[0.66rem] text-muted">{timeAgo(trade.closedAt ?? trade.expiresAt)}</p>
                          </Td>
                          <Td className="uppercase">{trade.direction} {trade.leverage}x</Td>
                          <Td className="tabular">{formatMoney(trade.amountCents)}</Td>
                          <Td className="tabular text-soft">{trade.exitPrice ? Number(trade.exitPrice).toLocaleString("en-US", { maximumFractionDigits: 6 }) : "—"}</Td>
                          <Td><StatusBadge status={trade.status} /></Td>
                          <Td className={cn("tabular font-semibold", trade.profitCents >= 0 ? "text-teal" : "text-rose")}>
                            {trade.profitCents >= 0 ? "+" : "−"}{formatMoney(Math.abs(trade.profitCents))}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </TableScroll>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Quick demo trade" subtitle="Simulated duration trade" icon={<Icon name="CandlestickChart" size={16} />} />
            <CardBody>
              <DemoTradePanel balanceCents={account.balanceCents} tradingPaused={controls.upgradeSignal} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Market watch"
              subtitle="Indicative demo pricing"
              action={<Link href="/trade/markets" className="text-[0.72rem] font-semibold text-brand-soft hover:underline">All markets</Link>}
              icon={<Icon name="Globe" size={16} />}
            />
            <CardBody className="space-y-1 px-2">
              {quotes.map((quote) => {
                const up = quote.changePct >= 0;
                return (
                  <Link
                    key={quote.symbol}
                    href={`/trade/demo?symbol=${encodeURIComponent(quote.symbol)}`}
                    className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-white/[0.03]"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-ink-2/70 text-muted">
                      <Icon name={quote.class === "crypto" ? "Bitcoin" : quote.class === "stocks" ? "BarChart3" : "Globe"} size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.78rem] font-semibold text-white">{quote.symbol}</span>
                      <span className="block truncate text-[0.64rem] text-muted">{quote.name}</span>
                    </span>
                    <span className="text-right">
                      <span className="tabular block text-[0.78rem] font-semibold text-white">
                        {formatQuotePrice(quote.price, quote.decimals)}
                      </span>
                      <span className={cn("tabular block text-[0.64rem] font-semibold", up ? "text-teal" : "text-rose")}>
                        {up ? "+" : ""}{quote.changePct.toFixed(2)}%
                      </span>
                    </span>
                  </Link>
                );
              })}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Outcome mix" subtitle="Distribution of all demo trades" icon={<Icon name="PieChart" size={16} />} />
            <CardBody>
              {outcome.length === 0 ? (
                <EmptyState icon="PieChart" title="No outcomes yet" description="Your trade outcomes will be summarised here." />
              ) : (
                <DonutChart segments={outcome} label="Distribution of demo trade outcomes" />
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <p className="text-[0.68rem] text-muted/70">
        Demo trades are simulated and settle against indicative demo pricing. No real funds, orders, custody or market execution are involved.
      </p>
    </div>
  );
}
