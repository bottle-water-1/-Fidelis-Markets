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
import { BotSubscribeForm } from "@/components/app/bot-subscribe-form";
import { PlanInvestForm } from "@/components/app/plan-invest-form";
import { SignalStrengthCard } from "@/components/app/signal-strength-card";
import { UpgradeRequestCard } from "@/components/app/upgrade-request-card";
import { listBotProducts } from "@/lib/bots";
import { UPGRADE_SIGNAL_PRODUCT_NAME, findUpgradeSignalProduct } from "@/lib/signal-packages";
import { demoStats, listDemoTrades } from "@/lib/demo-trading";
import { getReferralSummary } from "@/lib/referrals";
import { listUserDeposits } from "@/lib/deposits";
import { listUserWithdrawals } from "@/lib/withdrawals";
import { listPlans, listUserPlanSubscriptions } from "@/lib/plans";
import { getUserControls } from "@/lib/user-controls";
import { findUserById } from "@/lib/users";
import { cn, formatDate, formatMoney, timeAgo } from "@/lib/utils";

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

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ purchase?: string }>;
}) {
  const params = await searchParams;
  const purchaseIntent = params.purchase === "signal" || params.purchase === "plan" ? params.purchase : undefined;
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
    plans,
    subscriptions,
    controls,
    signalProducts,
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
    listPlans(db, { activeOnly: true }),
    listUserPlanSubscriptions(db, user.id),
    getUserControls(db, user.id),
    listBotProducts(db, "signal"),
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
  const withdrawalBlocked =
    controls.upgradePlan || controls.tradesRequiredForWithdrawal > 0 || controls.withdrawalCodeRequired;
  const featuredSignal = findUpgradeSignalProduct(signalProducts) ?? signalProducts[0];
  const signalName = featuredSignal?.name ?? UPGRADE_SIGNAL_PRODUCT_NAME;
  const upgradePlan = plans.find((plan) => plan.name === "Crypto Premium") ?? plans[0];
  const planName = upgradePlan?.name ?? "Crypto Premium";

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand" dot>Account overview</Badge>
            <StatusBadge status={user.status} />
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.1rem]">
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
            <Icon name="Gauge" size={16} /> Trading dashboard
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
              <p className="text-[0.86rem] font-semibold text-fg">Complete verification to access all features</p>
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

      {controls.signalStrength > 0 && <SignalStrengthCard value={controls.signalStrength} />}

      {controls.upgradeSignal && (
        <UpgradeRequestCard
          kind="signal"
          heading="Signal Request"
          icon="Radar"
          messageBefore="You must purchase the"
          highlightedName={signalName}
          messageAfter="signal package to be able to carry out trading operations."
          actionLabel="Buy the Signal Package"
          modalTitle="Purchase signal package"
          modalDescription={`Choose ${signalName} to continue trading.`}
          initialOpen={purchaseIntent === "signal"}
        >
          {featuredSignal ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-line bg-ink-2/50 p-3">
                <p className="text-[0.88rem] font-bold text-fg">{featuredSignal.name}</p>
                <p className="mt-1 text-[0.74rem] text-muted">
                  {formatMoney(Number(featuredSignal.priceMonthlyCents))} / month · {featuredSignal.successRatePct}% success rate
                </p>
              </div>
              <BotSubscribeForm
                productId={featuredSignal.id}
                min={0}
                label="Buy the Signal Package"
              />
              <ButtonLink href="/trade/signals" variant="outline" size="sm">
                View all signals <Icon name="ArrowRight" size={14} />
              </ButtonLink>
            </div>
          ) : (
            <p className="text-[0.82rem] text-muted">Signal packages are not available right now.</p>
          )}
        </UpgradeRequestCard>
      )}

      {controls.upgradePlan && (
        <UpgradeRequestCard
          kind="plan"
          heading="Plan Upgrade"
          icon="Sparkles"
          messageBefore="You must purchase the"
          highlightedName={planName}
          messageAfter="plan package to be able to request withdrawals."
          actionLabel="Buy the Plan Package"
          modalTitle="Upgrade your plan"
          modalDescription={`Choose ${planName} to continue with withdrawals.`}
          initialOpen={purchaseIntent === "plan"}
        >
          {upgradePlan ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-line bg-ink-2/50 p-3">
                <p className="text-[0.88rem] font-bold text-fg">{upgradePlan.name}</p>
                <p className="mt-1 text-[0.74rem] text-muted">
                  From {formatMoney(Number(upgradePlan.minAmountCents))} · {upgradePlan.durationDays}-day term
                </p>
              </div>
              <PlanInvestForm
                planId={upgradePlan.id}
                min={Number(upgradePlan.minAmountCents) / 100}
                max={Number(upgradePlan.maxAmountCents) / 100}
                roiPct={upgradePlan.roiPct}
                durationDays={upgradePlan.durationDays}
                payoutCadence={upgradePlan.payoutCadence}
              />
              <ButtonLink href="/investments" variant="outline" size="sm">
                Browse all plans <Icon name="ArrowRight" size={14} />
              </ButtonLink>
            </div>
          ) : (
            <p className="text-[0.82rem] text-muted">Plans are not available right now.</p>
          )}
        </UpgradeRequestCard>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Account balance" value={formatMoney(balanceCents)} sub="Available cash ledger" icon={<Icon name="Wallet" size={17} />} />
        <Stat label="Trading P&L" value={formatMoney(stats.pnlCents)} sub={`${stats.wins} wins · ${stats.losses} losses`} icon={<Icon name="TrendingUp" size={17} />} tone={stats.pnlCents >= 0 ? "up" : "down"} />
        <Stat label="Total deposit" value={formatMoney(depositCents)} sub="Approved funding" icon={<Icon name="ArrowDownToLine" size={17} />} />
        <Stat
          label={withdrawalBlocked ? "Withdrawal status" : "Available for withdrawal"}
          value={withdrawalBlocked ? "Review required" : formatMoney(kycApproved ? balanceCents : 0)}
          sub={
            withdrawalBlocked
              ? "See the withdrawal page for details"
              : kycApproved
                ? "Subject to staff review"
                : "Available after verification"
          }
          icon={<Icon name="Banknote" size={17} />}
          tone="gold"
        />
        <Stat label="Total withdrawal" value={formatMoney(withdrawalCents)} sub="Approved payouts" icon={<Icon name="ArrowUpFromLine" size={17} />} />
        <Stat label="Bonus" value={formatMoney(bonusCents)} sub="Promotional balance" icon={<Icon name="Gift" size={17} />} />
      </div>

      <Card>
        <CardHeader
          title="Investment plans"
          subtitle="Your subscriptions and currently available plans"
          action={
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/investments/portfolio" className="text-[0.74rem] font-semibold text-brand-soft hover:underline">
                My portfolio
              </Link>
              <Link href="/investments" className="text-[0.74rem] font-semibold text-brand-soft hover:underline">
                Browse plans
              </Link>
            </div>
          }
          icon={<Icon name="Layers" size={16} />}
        />
        <CardBody>
          {subscriptions.length > 0 ? (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {subscriptions.slice(0, 3).map((sub) => (
                <div key={sub.id} className="rounded-xl border border-line bg-ink-2/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-[0.82rem] font-semibold text-fg">{sub.planName ?? "Investment plan"}</p>
                    <span className="shrink-0 text-[0.64rem] font-semibold uppercase text-brand-soft">{sub.status}</span>
                  </div>
                  <p className="mt-1 tabular text-[0.78rem] text-soft">{formatMoney(sub.principalCents)} principal</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[0.66rem] text-muted">
                    <span>Expected {formatMoney(sub.expectedReturnCents)}</span>
                    <span>Matures {formatDate(sub.maturesAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : plans.length > 0 ? (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {plans.slice(0, 3).map((plan) => (
                <div key={plan.id} className="rounded-xl border border-line bg-ink-2/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-[0.82rem] font-semibold text-fg">{plan.name}</p>
                    <span className="shrink-0"><Badge tone="teal">{Number(plan.roiPct).toFixed(1)}% ROI</Badge></span>
                  </div>
                  <p className="mt-1 text-[0.72rem] text-muted">{plan.category} · {plan.durationDays} days</p>
                  <p className="mt-2 tabular text-[0.72rem] text-soft">From {formatMoney(plan.minAmountCents)}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="Layers"
              title="No plans available"
              description="Plan options will appear here when they are published."
              action={{ label: "View investments", href: "/investments" }}
            />
          )}
        </CardBody>
      </Card>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-4">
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
                mobileHeight={280}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Trading performance"
              subtitle="Cumulative realised P&L from closed trades"
              action={<Badge tone={stats.pnlCents >= 0 ? "teal" : "rose"} dot>{stats.winRate}% win rate</Badge>}
            />
            <CardBody className="pb-4">
              <div className="mb-2 flex flex-wrap items-baseline gap-3">
                <p className="tabular font-display text-[1.9rem] font-extrabold text-fg">
                  {formatMoney(stats.pnlCents)}
                </p>
                <span className="text-[0.72rem] text-muted">
                  {stats.total} trades · {stats.active} active · all time
                </span>
              </div>
              <TradingViewWidget
                scriptSrc={TRADINGVIEW_SCRIPTS.advancedChart}
                config={{
                  ...TRADINGVIEW_BASE_CONFIG,
                  symbol: "COINBASE:BTCUSD",
                  interval: "60",
                  range: "1M",
                  allow_symbol_change: true,
                  save_image: false,
                  calendar: false,
                  hide_side_toolbar: false,
                  withdateranges: true,
                  details: true,
                  theme: "dark",
                }}
                height={320}
                mobileHeight={240}
                allowFullscreen
                title="Performance chart"
              />
              <p className="mt-2 text-[0.68rem] text-muted">Live market chart. Use Enlarge for a landscape view.</p>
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
                  action={{ label: "Open trade", href: "/trade/demo" }}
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
                              <p className="font-semibold text-fg">{trade.symbol}</p>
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

        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader
              title="Market watch"
              subtitle="Market pricing"
              action={<Link href="/trade/markets" className="text-[0.72rem] font-semibold text-brand-soft hover:underline">All markets</Link>}
            />
            <CardBody className="pt-0">
              <TradingViewWidget
                scriptSrc={TRADINGVIEW_SCRIPTS.marketQuotes}
                config={MARKET_QUOTES_CONFIG}
                height={360}
                mobileHeight={280}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Quick actions" subtitle="Manage your account" />
            <CardBody className="grid gap-2">
              <Link href="/wallet/deposit" className="flex items-center justify-between rounded-xl border border-line bg-ink-2/40 px-3 py-2.5 text-[0.8rem] text-soft hover:border-line-2 hover:text-fg">
                <span className="flex items-center gap-2"><Icon name="ArrowDownToLine" size={15} className="text-teal" /> Deposit funds</span>
                <Icon name="ChevronRight" size={14} className="text-muted" />
              </Link>
              <Link href="/wallet/withdraw" className="flex items-center justify-between rounded-xl border border-line bg-ink-2/40 px-3 py-2.5 text-[0.8rem] text-soft hover:border-line-2 hover:text-fg">
                <span className="flex items-center gap-2"><Icon name="ArrowUpFromLine" size={15} className="text-gold" /> Withdraw funds</span>
                <Icon name="ChevronRight" size={14} className="text-muted" />
              </Link>
              <Link href="/support" className="flex items-center justify-between rounded-xl border border-line bg-ink-2/40 px-3 py-2.5 text-[0.8rem] text-soft hover:border-line-2 hover:text-fg">
                <span className="flex items-center gap-2"><Icon name="LifeBuoy" size={15} className="text-brand-soft" /> Contact support</span>
                <Icon name="ChevronRight" size={14} className="text-muted" />
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-gold">
              <Icon name="Gift" size={14} /> Referral program
            </p>
            <h3 className="mt-1.5 font-display text-[1.15rem] font-bold text-fg">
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
            mobileHeight={300}
          />
        </CardBody>
      </Card>
    </div>
  );
}
