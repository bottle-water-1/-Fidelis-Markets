import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Faq } from "@/components/marketing/faq";
import { PriceTicker } from "@/components/ui/ticker";
import { MarketBoard } from "@/components/marketing/market-board";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Reveal } from "@/components/ui/reveal";
import { getQuotes } from "@/lib/market";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Fidelis Markets - Trade and invest from one account",
  description:
    "Place market and limit orders, use fixed-term investment plans, and track deposits, withdrawals, and balances in a recorded ledger.",
};

const markets = [
  {
    name: "Crypto",
    desc: "Place market or limit orders on listed crypto pairs. Open positions stay in your portfolio until you close them.",
  },
  {
    name: "Stocks",
    desc: "Trade listed stock instruments from the same account and dashboard as your other positions.",
  },
  {
    name: "Forex",
    desc: "Trade listed currency pairs with market and limit orders.",
  },
  {
    name: "Commodities",
    desc: "Trade listed commodity instruments, including metals and energy markets.",
  },
  {
    name: "Bonds",
    desc: "Access listed bond instruments from the same order ticket and portfolio view.",
  },
  {
    name: "Copy trading",
    desc: "Allocate funds to a lead trader. Profit is credited to your balance, and you can stop copying to return the allocation.",
  },
];

const plans = [
  {
    name: "Starter",
    category: "Fixed-term plan",
    min: "$300 minimum",
    duration: "21-day term",
    rate: "3.5% stated return per period",
  },
  {
    name: "Growth",
    category: "Fixed-term plan",
    min: "$2,000 minimum",
    duration: "60-day term",
    rate: "4.0% stated return per period",
  },
  {
    name: "Property",
    category: "Fixed-term plan",
    min: "$1,000 minimum",
    duration: "120-day term",
    rate: "2.0% stated return per period",
  },
];

const controls = [
  {
    title: "Recorded balances",
    desc: "Deposits, withdrawals, transfers, fees, and plan movements are posted as ledger entries so balance changes can be traced.",
  },
  {
    title: "Withdrawal verification",
    desc: "When you request a withdrawal, the amount is held, a 6-digit code is sent to your email, and the payout is settled after code verification and review.",
  },
  {
    title: "Identity checks",
    desc: "KYC status is stored on the account and used before funding and trading actions.",
  },
  {
    title: "Separate staff access",
    desc: "Client and staff areas use separate sessions. Staff actions are limited by role and recorded.",
  },
];

export default function HomePage() {
  const quotes = getQuotes([
    "BTC/USD",
    "ETH/USD",
    "EUR/USD",
    "GBP/USD",
    "AAPL",
    "TSLA",
    "NVDA",
    "XAU/USD",
    "SOL/USD",
  ]);

  return (
    <div className="min-h-screen bg-ink text-fg">
      <SiteNav />

      <main>
        <section className="border-b border-line/70 pt-[112px]">
          <div className="mx-auto max-w-7xl px-5 pb-16 lg:px-8 lg:pb-20">
            <div className="grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
              <Reveal>
                <div className="max-w-2xl">
                  <p className="text-sm font-medium text-brand">Trading and investment workspace</p>
                  <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-fg sm:text-5xl lg:text-6xl">
                    Trade and invest from one account.
                  </h1>
                  <p className="mt-6 max-w-xl text-base leading-7 text-soft sm:text-lg">
                    Fidelis Markets lets you place market and limit orders on crypto, stocks, forex,
                    commodities, and bonds. You can also use fixed-term investment plans. Deposits,
                    withdrawals, transfers, and balances are recorded in a ledger.
                  </p>
                  <div className="mt-8">
                    <ButtonLink href="/register" size="lg">
                      Create account
                    </ButtonLink>
                  </div>
                  <p className="mt-6 text-sm text-muted">
                    Identity verification is required before funding or trading.
                  </p>
                </div>
              </Reveal>

              <Reveal delay={0.08}>
                <MarketBoard initialQuotes={quotes} symbols={["BTC","ETH","EURUSD","AAPL","XAUUSD","SOL"]} />
              </Reveal>
            </div>
          </div>

          <PriceTicker quotes={quotes} />
        </section>

        <section id="products" className="border-b border-line/70 py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-brand">Markets</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                  Markets and services available on the platform
                </h2>
                <p className="mt-4 text-base leading-7 text-muted">
                  Each market uses the same account balance, order ticket, and portfolio view.
                </p>
              </div>
            </Reveal>

            <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {markets.map((item, i) => (
                <Reveal key={item.name} delay={i * 0.04}>
                  <div className="h-full rounded-xl border border-line bg-panel/40 p-5">
                    <p className="text-base font-semibold text-fg">{item.name}</p>
                    <p className="mt-3 text-sm leading-6 text-muted">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="plans" className="border-b border-line/70 py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-brand">Investment plans</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                  Fixed-term plans with published terms
                </h2>
                <p className="mt-4 text-base leading-7 text-muted">
                  Plans show the minimum amount, term length, and stated return before you allocate funds.
                  Stated returns are plan terms, not a guarantee of profit.
                </p>
              </div>
            </Reveal>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {plans.map((p, i) => (
                <Reveal key={p.name} delay={i * 0.04}>
                  <div className="h-full rounded-xl border border-line bg-panel/40 p-5">
                    <p className="text-sm text-muted">{p.category}</p>
                    <h3 className="mt-2 font-display text-xl font-semibold text-fg">{p.name}</h3>
                    <dl className="mt-5 space-y-3 text-sm">
                      <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-3">
                        <dt className="text-muted">Minimum</dt>
                        <dd className="font-medium text-fg">{p.min}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-3">
                        <dt className="text-muted">Term</dt>
                        <dd className="font-medium text-fg">{p.duration}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-muted">Stated return</dt>
                        <dd className="font-medium text-fg">{p.rate}</dd>
                      </div>
                    </dl>
                  </div>
                </Reveal>
              ))}
            </div>

            <Reveal delay={0.08}>
              <p className="mt-6 text-sm text-muted">
                <Link href="/plans" className="font-medium text-brand hover:text-brand-soft">
                  View all plans
                </Link>
              </p>
            </Reveal>
          </div>
        </section>

        <section id="why" className="border-b border-line/70 py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-brand">How money moves</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                  Deposits, withdrawals, and balances follow a recorded process
                </h2>
                <p className="mt-4 text-base leading-7 text-muted">
                  The platform is set up so account actions leave a record that can be reviewed.
                </p>
              </div>
            </Reveal>

            <div className="mt-10 grid gap-8 md:grid-cols-2">
              {controls.map((item, i) => (
                <Reveal key={item.title} delay={i * 0.04}>
                  <div className="border-t border-line pt-5">
                    <h3 className="text-base font-semibold text-fg">{item.title}</h3>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="security" className="border-b border-line/70 py-16 lg:py-20">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:px-8">
            <Reveal>
              <div>
                <p className="text-sm font-medium text-brand">Account access</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                  Account access and records
                </h2>
                <p className="mt-4 max-w-lg text-base leading-7 text-muted">
                  Passwords are stored as hashes. Client and admin sessions are separate.
                  Staff actions that affect accounts are written to audit records.
                </p>
              </div>
            </Reveal>

            <Reveal delay={0.06}>
              <div className="rounded-xl border border-line bg-panel/40 p-6">
                <dl className="space-y-4 text-sm">
                  {[
                    ["Deposits", "USDT (TRC20), USDT (ERC20), Bitcoin, Ethereum. Requests are reviewed before crediting."],
                    ["Withdrawals", "Amount is held, a 6-digit code is emailed, then the request is verified and reviewed."],
                    ["Plan returns", "Rates are shown as plan terms. Returns are not guaranteed."],
                    ["Support", "Support requests are handled through the contact and ticket channels shown on the site."],
                  ].map(([label, value]) => (
                    <div key={label} className="grid gap-1 border-b border-line/70 pb-4 last:border-b-0 last:pb-0 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4">
                      <dt className="font-medium text-fg">{label}</dt>
                      <dd className="leading-6 text-muted">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Reveal>
          </div>
        </section>

        <section id="faq" className="border-b border-line/70 py-16 lg:py-20">
          <div className="mx-auto max-w-4xl px-5 lg:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-brand">Questions</p>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                  Common questions
                </h2>
              </div>
            </Reveal>
            <Faq />
          </div>
        </section>

        <section className="py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-5 lg:px-8">
            <Reveal>
              <div className="rounded-xl border border-line bg-panel/40 px-6 py-8 sm:px-8">
                <div className="max-w-2xl">
                  <p className="text-sm font-medium text-brand">{BRAND.name}</p>
                  <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                    Open an account
                  </h2>
                  <p className="mt-4 text-base leading-7 text-muted">
                    Create an account to access the dashboard, submit funding requests, and place orders.
                  </p>
                  <div className="mt-6">
                    <ButtonLink href="/register" size="lg">
                      Create account
                    </ButtonLink>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
