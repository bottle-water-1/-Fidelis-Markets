import type { Metadata } from "next";
import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { AreaChart } from "@/components/ui/chart";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { Td, Th, Table, TableScroll } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { accountBalanceCents, ensureUserAccount, userCashBalanceCents } from "@/lib/ledger";
import { isKycApproved, kycStatusForUser } from "@/lib/kyc";
import { TRADINGVIEW_BASE_CONFIG, TRADINGVIEW_SCRIPTS } from "@/lib/tradingview";
import { TradingViewWidget } from "@/components/app/tradingview-widget";
import { demoStats, listDemoTrades } from "@/lib/demo-trading";
import { getReferralSummary } from "@/lib/referrals";
import { listUserDeposits } from "@/lib/deposits";
import { listUserWithdrawals } from "@/lib/withdrawals";
import { findUserById } from "@/lib/users";
import { cn, formatMoney, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

const TRADE_META: Record<string, { label: string; tone: string }> = {
  open: { label: "Open", tone: "text-brand-soft" },
  won: { label: "Won", tone: "text-teal" },
  lost: { label: "Lost", tone: "text-rose" },
  closed: { label: "Closed", tone: "text-muted" },
};

const CHART_CONFIG = {
  ...TRADINGVIEW_BASE_CONFIG,
  autosize: true,
  symbol: "BINANCE:BTCUSDT",
  interval: "30",
  timezone: "Etc/UTC",
  theme: "dark",
  style: "1",
  allow_symbol_change: true,
  hide_side_toolbar: false,
  calendar: false,
  support_host: "https://www.tradingview.com",
};

const MARKET_QUOTES_CONFIG = {
  ...TRADINGVIEW_BASE_CONFIG,
  // TradingView's embed script only accepts `symbolsGroups` (camelCase), with
  // `name`/`displayName` on each entry. `groups` / `proName` are silently
  // dropped and the widget falls back to default indices.
  symbolsGroups: [
    {
      name: "Crypto",
      originalName: "Crypto",
      symbols: [
        { name: "BINANCE:BTCUSDT", displayName: "Bitcoin" },
        { name: "BINANCE:ETHUSDT", displayName: "Ethereum" },
        { name: "BINANCE:SOLUSDT", displayName: "Solana" },
      ],
    },
    {
      name: "Forex",
      originalName: "Forex",
      symbols: [
        { name: "FX:EURUSD", displayName: "Euro / US Dollar" },
        { name: "FX:GBPUSD", displayName: "British Pound / US Dollar" },
      ],
    },
  ],
  showSymbolLogo: true,
};

const TIMELINE_CONFIG = {
  ...TRADINGVIEW_BASE_CONFIG,
  // `feedMode` is not a supported embed property — `market` alone selects the
  // market feed. Explicit dimensions stop the 830px default from overflowing.
  market: "crypto",
  displayMode: "regular",
  width: "100%",
  height: 420,
};

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const db = await getDb();
  const [
    balanceCents,
    bonusCents,
    kycStatus,
    kycApproved,
    deposits,
    withdrawals,
    trades,
    stats,
    referral,
    profile,
  ] = await Promise.all([
    userCashBalanceCents(db, user.id),
    ensureUserAccount(db, user.id, "bonus").then((id) => accountBalanceCents(db, id)),
    kycStatusForUser(db, user.id),
    isKycApproved(db, user.id),
    listUserDeposits(db, user.id, 200),
    listUserWithdrawals(db, user.id, 200),
    listDemoTrades(db, user.id, 50),
    demoStats(db, user.id),
    getReferralSummary(db, user.id),
    findUserById(db, user.id),
  ]);

  const depositCents = deposits
    .filter((item) => item.status === "approved")
    .reduce((sum, item) => sum + item.amountCents, 0);
  const withdrawalCents = withdrawals
    .filter((item) => item.status === "approved")
    .reduce((sum, item) => sum + item.amountCents, 0);

  const closed = trades.filter((trade) => trade.status !== "open").slice(0, 24).reverse();
  let running = 0;
  const curve = closed.map((trade) => {
    running += trade.profitCents;
    return running / 100;
  });
  const chartValues = curve.length > 1 ? curve : [0, 0];

  const firstName = user.firstName || user.displayName.split(" ")[0] || "there";
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const referralCode = profile?.referralId;
  const referralLink = referralCode
    ? `/register?ref=${encodeURIComponent(referralCode)}`
    : "/register";

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand" dot>Account overview</Badge>
            <StatusBadge status={user.status} />
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.1rem]">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-1 text-[0.85rem] text-muted">
            {dateLabel} · Here is how your account is doing today.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/wallet/deposit" variant="secondary" size="md">
            <Icon name="ArrowDownToLine" size={16} /> Deposit
          </ButtonLink>
          <ButtonLink href="/trade/demo/dashboard" size="md">
            <Icon name="Gauge" size={16} /> Demo dashboard
          </ButtonLink>
          <ButtonLink href="/investments" variant="outline" size="md">
            <Icon name="Layers" size={16} /> Invest
          </ButtonLink>
        </div>
      </div>

      {!kycApproved && (
        <div className="flex flex-col gap-3 rounded-2xl border border-gold/25 bg-gold/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold/10 text-gold">
              <Icon name="ShieldCheck" size={17} />
            </span>
            <div>
              <p className="text-[0.86rem] font-semibold text-white">Complete verification to access all features</p>
              <p className="mt-0.5 text-[0.76rem] text-gold/80">
                Identity status: {kycStatus.replace(/_/g, " ")}. Trading and funding need an approved profile.
              </p>
            </div>
          </div>
          <ButtonLink href="/verify" size="sm" variant="gold">
            Verify identity <Icon name="ArrowRight" size={14} />
          </ButtonLink>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Account balance" value={formatMoney(balanceCents)} sub="Available cash ledger" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Total profit" value={formatMoney(stats.pnlCents)} sub={`${stats.wins} wins · ${stats.losses} losses`} icon={<Icon name="TrendingUp" size={17} />} tone={stats.pnlCents >= 0 ? "up" : "down"} />
        <Stat label="Total deposit" value={formatMoney(depositCents)} sub="Approved funding" icon={<Icon name="ArrowDownToLine" size={17} />} />
        <Stat label="Available for withdrawal" value={formatMoney(kycApproved ? balanceCents : 0)} sub={kycApproved ? "Subject to staff review" : "Available after verification"} icon={<Icon name="Banknote" size={17} />} tone="gold" />
        <Stat label="Total withdrawal" value={formatMoney(withdrawalCents)} sub="Approved payouts" icon={<Icon name="ArrowUpFromLine" size={17} />} />
        <Stat label="Bonus" value={formatMoney(bonusCents)} sub="Promotional balance" icon={<Icon name="Gift" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader
              title="Live chart"
              subtitle="Bitcoin / US Dollar · 30-minute candles"
            />
            <CardBody className="pt-0">
              <TradingViewWidget
                scriptSrc={TRADINGVIEW_SCRIPTS.advancedChart}
                config={CHART_CONFIG}
                height={520}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Portfolio performance"
              subtitle="Cumulative realised P&L from closed trades"
              action={<Badge tone={stats.pnlCents >= 0 ? "teal" : "rose"} dot>{stats.winRate}% win rate</Badge>}
            />
            <CardBody className="pb-4">
              <div className="mb-2 flex flex-wrap items-baseline gap-3">
                <p className="tabular font-display text-[1.9rem] font-extrabold text-white">
                  {formatMoney(stats.pnlCents)}
                </p>
                <span className="text-[0.72rem] text-muted">
                  {stats.total} trades · {stats.active} active · all time
                </span>
              </div>
              <AreaChart
                values={chartValues}
                label="Cumulative realised profit and loss from closed trades"
                tone={stats.pnlCents >= 0 ? "teal" : "rose"}
                height={210}
              />
              <p className="mt-2 text-[0.66rem] text-muted/70">
                Past performance is not a reliable indicator of future results.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Latest trades"
              subtitle="Most recent positions"
              action={<Link href="/trade/history" className="inline-flex items-center gap-1 text-[0.76rem] font-semibold text-brand-soft hover:underline">View all <Icon name="ArrowRight" size={13} /></Link>}
            />
            <CardBody className="px-0 pb-0">
              {trades.length === 0 ? (
                <EmptyState
                  icon="CandlestickChart"
                  title="No trades yet"
                  description="Open a trade to see your positions here."
                  action={{ label: "Open demo trade", href: "/trade/demo" }}
                />
              ) : (
                <TableScroll label="Latest trades" className="rounded-none border-0">
                  <Table>
                    <thead>
                      <tr>
                        <Th>Instrument</Th>
                        <Th>Side</Th>
                        <Th>Amount</Th>
                        <Th>Status</Th>
                        <Th>P&amp;L</Th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {trades.slice(0, 6).map((trade) => {
                        const meta = TRADE_META[trade.status] ?? { label: trade.status, tone: "text-soft" };
                        return (
                          <tr key={trade.id} className="hover:bg-white/[0.02]">
                            <Td>
                              <p className="font-semibold text-white">{trade.symbol}</p>
                              <p className="text-[0.66rem] text-muted">{timeAgo(trade.openedAt)}</p>
                            </Td>
                            <Td className="uppercase">{trade.direction}</Td>
                            <Td className="tabular">{formatMoney(trade.amountCents)}</Td>
                            <Td><span className={cn("font-semibold", meta.tone)}>{meta.label}</span></Td>
                            <Td className={cn("tabular font-semibold", trade.profitCents >= 0 ? "text-teal" : "text-rose")}>
                              {trade.status === "open" ? "—" : formatMoney(trade.profitCents)}
                            </Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </TableScroll>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader
              title="Market watch"
              subtitle="Indicative pricing"
              action={<Link href="/trade/markets" className="text-[0.72rem] font-semibold text-brand-soft hover:underline">All markets</Link>}
            />
            <CardBody className="pt-0">
              <TradingViewWidget
                scriptSrc={TRADINGVIEW_SCRIPTS.marketQuotes}
                config={MARKET_QUOTES_CONFIG}
                height={360}
              />
            </CardBody>
          </Card>

          <div className="relative overflow-hidden rounded-2xl border border-brand/25 bg-[linear-gradient(135deg,rgba(30,52,92,0.55),rgba(9,20,34,0.9))] p-5">
            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand/25 blur-3xl" />
            <p className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-brand-soft">
              <Icon name="Wallet" size={14} /> Wallet connection
            </p>
            <p className="mt-2 font-display text-[1.05rem] font-bold text-white">
              Preview wallet linking
            </p>
            <p className="mt-1 text-[0.78rem] leading-relaxed text-muted">
              Connect a supported wallet address to explore the linking flow. No assets are moved and no signature is requested.
            </p>
            <div className="mt-3">
              <ButtonLink href="/wallet/connect" size="sm" variant="secondary">
                Connect wallet <Icon name="ArrowRight" size={14} />
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-gold">
              <Icon name="Gift" size={14} /> Referral program
            </p>
            <h3 className="mt-1.5 font-display text-[1.15rem] font-bold text-white">
              {referral.totalReferrals} referrals · {referral.tier} tier
            </h3>
            <p className="mt-1 max-w-xl text-[0.8rem] text-muted">
              Share your link. Track referrals and rewards from your account.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <code className="hidden rounded-lg border border-line bg-ink-2/70 px-3 py-2 text-[0.72rem] text-soft sm:block">
              {referralLink}
            </code>
            <CopyButton value={referralLink} variant="button" label="Copy link" />
            <ButtonLink href="/referrals" variant="outline" size="sm">
              View all <Icon name="ArrowRight" size={14} />
            </ButtonLink>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Top stories"
          subtitle="Crypto market headlines"
        />
        <CardBody className="pt-0">
          <TradingViewWidget
            scriptSrc={TRADINGVIEW_SCRIPTS.timeline}
            config={TIMELINE_CONFIG}
            height={420}
          />
        </CardBody>
      </Card>
    </div>
  );
}
