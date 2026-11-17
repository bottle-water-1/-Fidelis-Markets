import type { Metadata } from "next";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Faq } from "@/components/marketing/faq";
import { PriceTicker } from "@/components/ui/ticker";
import { ButtonLink } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Reveal, Stagger, StaggerItem } from "@/components/ui/reveal";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Badge } from "@/components/ui/badge";
import { getQuotes } from "@/lib/market";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Fidelis Markets — Trade. Invest. Grow.",
  description:
    "A multi-asset trading and investment platform built around transparency, security and disciplined execution.",
};

const products: { name: string; icon: IconName; desc: string; tag: string }[] = [
  {
    name: "Cryptocurrency",
    icon: "Bitcoin",
    desc: "24/7 access to major digital assets with deep liquidity and tight spreads.",
    tag: "50+ pairs",
  },
  {
    name: "Global Stocks",
    icon: "BarChart3",
    desc: "Trade blue-chip equities and growth leaders from a single account.",
    tag: "39 names",
  },
  {
    name: "Foreign Exchange",
    icon: "Globe",
    desc: "Major and minor FX pairs with institutional-style execution.",
    tag: "24 pairs",
  },
  {
    name: "Commodities",
    icon: "Coins",
    desc: "Gold, energy and agriculture exposed through clean, liquid markets.",
    tag: "14 markets",
  },
  {
    name: "Bonds & Yields",
    icon: "Landmark",
    desc: "Navigate rate cycles with sovereign and corporate yield instruments.",
    tag: "7 tenors",
  },
  {
    name: "Managed Portfolios",
    icon: "PieChart",
    desc: "Rules-based, risk-tiered portfolios rebalanced by our in-house desk.",
    tag: "3 risk tiers",
  },
];

const plans = [
  {
    name: "Crypto Growth",
    category: "Cryptocurrency",
    min: "$300",
    duration: "21 days",
    rate: "3.5%",
    tone: "brand" as const,
  },
  {
    name: "Stock Premium",
    category: "Stock Market",
    min: "$2,000",
    duration: "60 days",
    rate: "4.0%",
    tone: "gold" as const,
  },
  {
    name: "Real Estate Growth",
    category: "Real Estate",
    min: "$1,000",
    duration: "120 days",
    rate: "2.0%",
    tone: "teal" as const,
  },
];

const features: { title: string; desc: string; icon: IconName }[] = [
  {
    title: "One platform, every market",
    desc: "Crypto, equities, FX, commodities and bonds — unified in a single, fast workspace.",
    icon: "Layers",
  },
  {
    title: "Security by architecture",
    desc: "Hashed credentials, isolated staff access, role-based permissions and immutable audit trails.",
    icon: "ShieldCheck",
  },
  {
    title: "Transparent by default",
    desc: "Clear pricing, explicit risk controls and no hidden fees buried in the fine print.",
    icon: "Eye",
  },
  {
    title: "People when it matters",
    desc: "Human support around the clock, plus guided onboarding and a risk-free demo.",
    icon: "LifeBuoy",
  },
];

const securityPoints: { title: string; desc: string; icon: IconName }[] = [
  {
    title: "KYC & AML ready",
    desc: "Identity verification workflows built for regulated onboarding from day one.",
    icon: "Fingerprint",
  },
  {
    title: "Segregated ledger",
    desc: "Every balance change is a double-entry posting — reconciled, immutable and auditable.",
    icon: "Receipt",
  },
  {
    title: "Two-factor staff access",
    desc: "Separate admin sessions, mandatory 2FA and two-person review on money movement.",
    icon: "Lock",
  },
];

function HeroChart() {
  return (
    <div className="relative">
      <div className="glass panel-glow relative overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-line/80 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold/15 text-gold ring-1 ring-gold/25">
              <Icon name="Bitcoin" size={17} />
            </span>
            <div>
              <p className="text-[0.82rem] font-semibold text-white">BTC / USD</p>
              <p className="text-[0.66rem] text-muted">Bitcoin · Spot</p>
            </div>
          </div>
          <div className="text-right">
            <p className="tabular font-display text-[1.05rem] font-bold text-white">64,262.00</p>
            <p className="tabular text-[0.7rem] font-semibold text-teal">+1.42% · +$901.20</p>
          </div>
        </div>

        <div className="relative px-2 pb-2 pt-4">
          <svg viewBox="0 0 520 210" className="h-[190px] w-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22d3a7" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#22d3a7" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="lineStroke" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#4f8cff" />
                <stop offset="100%" stopColor="#22d3a7" />
              </linearGradient>
            </defs>
            {[42, 84, 126, 168].map((y) => (
              <line
                key={y}
                x1="0"
                x2="520"
                y1={y}
                y2={y}
                stroke="rgba(120,155,210,0.10)"
                strokeDasharray="4 6"
              />
            ))}
            <path
              d="M0 168 C28 160 44 150 62 156 C80 162 94 138 112 144 C130 150 146 118 166 126 C186 134 200 104 222 112 C244 120 258 128 280 100 C302 72 316 88 338 76 C360 64 374 44 396 54 C418 64 432 34 452 42 C472 50 494 28 520 30 L520 210 L0 210 Z"
              fill="url(#areaFill)"
            />
            <path
              d="M0 168 C28 160 44 150 62 156 C80 162 94 138 112 144 C130 150 146 118 166 126 C186 134 200 104 222 112 C244 120 258 128 280 100 C302 72 316 88 338 76 C360 64 374 44 396 54 C418 64 432 34 452 42 C472 50 494 28 520 30"
              fill="none"
              stroke="url(#lineStroke)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="draw-line"
            />
            <circle cx="520" cy="30" r="4.5" fill="#22d3a7" />
            <circle cx="520" cy="30" r="10" fill="#22d3a7" opacity="0.18" />
          </svg>
          <div className="absolute right-2 top-2 flex gap-1 rounded-lg border border-line bg-ink/80 p-1">
            {["1H", "1D", "1W", "1M"].map((t, i) => (
              <span
                key={t}
                className={
                  i === 1
                    ? "rounded-md bg-brand/20 px-2 py-1 text-[0.62rem] font-semibold text-brand-soft"
                    : "px-2 py-1 text-[0.62rem] text-muted"
                }
              >
                {t}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-px border-t border-line/80 bg-line/40">
          {[
            { k: "24h High", v: "65,104.20" },
            { k: "24h Low", v: "62,880.10" },
            { k: "24h Volume", v: "$55.88B" },
          ].map((s) => (
            <div key={s.k} className="bg-panel/90 px-4 py-3">
              <p className="text-[0.6rem] uppercase tracking-[0.14em] text-muted">{s.k}</p>
              <p className="tabular mt-0.5 text-[0.78rem] font-semibold text-white">{s.v}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="glass absolute -left-5 top-1/3 hidden w-[172px] rounded-xl p-3 shadow-2xl animate-float sm:block">
        <p className="text-[0.62rem] uppercase tracking-[0.14em] text-muted">Portfolio</p>
        <p className="tabular mt-1 font-display text-lg font-bold text-white">$18,420.55</p>
        <p className="tabular mt-0.5 flex items-center gap-1 text-[0.7rem] font-semibold text-teal">
          <Icon name="TrendingUp" size={13} /> +12.84% this month
        </p>
      </div>

      <div
        className="glass absolute -right-4 bottom-10 hidden w-[184px] rounded-xl p-3 shadow-2xl animate-float-slow sm:block"
        style={{ animationDelay: "1.4s" }}
      >
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand/15 text-brand-soft">
            <Icon name="Users" size={14} />
          </span>
          <p className="text-[0.72rem] font-semibold text-white">Copy trading</p>
        </div>
        <p className="mt-2 text-[0.66rem] leading-relaxed text-muted">
          84 verified strategy providers
        </p>
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[78%] rounded-full bg-[linear-gradient(90deg,#4f8cff,#22d3a7)]" />
        </div>
      </div>
    </div>
  );
}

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
    <div className="relative min-h-screen overflow-x-hidden">
      <SiteNav />

      {/* Hero */}
      <section className="relative pt-[112px]">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute inset-0 grid-bg" />
          <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand/20 blur-[140px]" />
          <div className="absolute right-0 top-40 h-[380px] w-[380px] rounded-full bg-teal/10 blur-[120px]" />
          <div className="absolute inset-0 noise" />
        </div>

        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-24">
          <div>
            <Reveal>
              <div className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-panel/70 px-3 py-1.5 text-[0.72rem] font-medium text-soft">
                <span className="h-1.5 w-1.5 rounded-full bg-teal animate-pulse-ring" />
                Live markets · Demo environment
                <span className="mx-1 h-3 w-px bg-line-2" />
                <span className="text-muted">v1.0</span>
              </div>
            </Reveal>

            <Reveal delay={0.06}>
              <h1 className="mt-6 font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
                Trade global markets on a platform{" "}
                <span className="text-gradient">built on trust.</span>
              </h1>
            </Reveal>

            <Reveal delay={0.12}>
              <p className="mt-6 max-w-xl text-[1.02rem] leading-relaxed text-soft">
                Fidelis Markets unifies crypto, equities, FX and commodities in one disciplined
                workspace — with transparent pricing, institutional-grade controls and a risk-free
                demo to start.
              </p>
            </Reveal>

            <Reveal delay={0.18}>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/register" size="lg" className="group">
                  Open free account
                  <Icon
                    name="ArrowRight"
                    size={17}
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </ButtonLink>
                <ButtonLink href="/login" size="lg" variant="outline">
                  <Icon name="CandlestickChart" size={17} />
                  Explore the dashboard
                </ButtonLink>
              </div>
            </Reveal>

            <Reveal delay={0.24}>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.76rem] text-muted">
                {["No hidden fees", "24/7 human support", "Bank-grade security", "Cancel anytime"].map(
                  (item) => (
                    <span key={item} className="inline-flex items-center gap-1.5">
                      <Icon name="Check" size={13} className="text-teal" />
                      {item}
                    </span>
                  ),
                )}
              </div>
            </Reveal>
          </div>

          <Reveal delay={0.15} y={28}>
            <HeroChart />
          </Reveal>
        </div>

        <PriceTicker quotes={quotes} />
      </section>

      {/* Metrics */}
      <section className="mx-auto max-w-7xl px-5 py-14 lg:px-8">
        <Stagger className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Monthly volume", value: 1.2, suffix: "B+", prefix: "$", decimals: 1 },
            { label: "Tradable instruments", value: 120, suffix: "+", prefix: "", decimals: 0 },
            { label: "Platform uptime", value: 99.99, suffix: "%", prefix: "", decimals: 2 },
            { label: "Support coverage", value: 24, suffix: "/7", prefix: "", decimals: 0 },
          ].map((m) => (
            <StaggerItem key={m.label}>
              <div className="rounded-2xl border border-line bg-panel/50 p-5">
                <p className="text-[0.68rem] uppercase tracking-[0.16em] text-muted">{m.label}</p>
                <p className="mt-2 font-display text-[1.7rem] font-extrabold text-white tabular">
                  {m.prefix}
                  <AnimatedNumber value={m.value} decimals={m.decimals} />
                  {m.suffix}
                </p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
        <p className="mt-3 text-[0.66rem] text-muted/70">
          Illustrative demo metrics. Not a representation of actual performance.
        </p>
      </section>

      {/* Products */}
      <section id="products" className="relative scroll-mt-24 border-t border-line/70 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <Reveal>
            <div className="max-w-2xl">
              <Badge tone="brand">Products</Badge>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Every major market. One account.
              </h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
                Cash products, leveraged instruments and managed portfolios — engineered for clarity
                and speed.
              </p>
            </div>
          </Reveal>

          <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <StaggerItem key={p.name}>
                <a
                  href="/register"
                  className="group relative block h-full overflow-hidden rounded-2xl border border-line bg-panel/50 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-brand/40 hover:bg-panel/90"
                >
                  <div className="absolute inset-x-0 top-0 h-px divider-gradient opacity-0 transition-opacity group-hover:opacity-100" />
                  <div className="flex items-start justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand/10 text-brand-soft ring-1 ring-brand/20 transition-colors group-hover:bg-brand/15">
                      <Icon name={p.icon} size={20} />
                    </span>
                    <span className="rounded-full border border-line bg-ink/60 px-2.5 py-1 text-[0.62rem] font-medium text-muted">
                      {p.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-[1.02rem] font-bold text-white">{p.name}</h3>
                  <p className="mt-1.5 text-[0.82rem] leading-relaxed text-muted">{p.desc}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[0.78rem] font-semibold text-brand-soft">
                    Explore
                    <Icon
                      name="ArrowUpRight"
                      size={14}
                      className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </span>
                </a>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* Plans */}
      <section id="plans" className="relative scroll-mt-24 border-t border-line/70 py-20">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute left-1/2 top-0 h-[320px] w-[760px] -translate-x-1/2 rounded-full bg-gold/[0.06] blur-[120px]" />
        </div>
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
            <Reveal>
              <div className="max-w-2xl">
                <Badge tone="gold">Investment plans</Badge>
                <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  Structured plans for every horizon.
                </h2>
                <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
                  Choose a term that fits your goals. Every plan is fully transparent: minimum,
                  duration and target return shown up front.
                </p>
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <ButtonLink href="/register" variant="outline">
                View all plans
                <Icon name="ArrowRight" size={16} />
              </ButtonLink>
            </Reveal>
          </div>

          <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => (
              <StaggerItem key={p.name}>
                <div className="group relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(180deg,rgba(18,27,43,0.7),rgba(9,14,24,0.9))] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-gold/30">
                  <div className="flex items-center justify-between">
                    <Badge tone={p.tone}>{p.category}</Badge>
                    <span className="font-display text-xl font-extrabold text-gradient-gold">
                      {p.rate}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">{p.name}</h3>
                  <div className="mt-4 space-y-2 text-[0.8rem]">
                    <div className="flex items-center justify-between border-b border-line/70 pb-2">
                      <span className="text-muted">Minimum</span>
                      <span className="font-semibold text-white">{p.min}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-line/70 pb-2">
                      <span className="text-muted">Duration</span>
                      <span className="font-semibold text-white">{p.duration}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Target return</span>
                      <span className="font-semibold text-teal">{p.rate} / period</span>
                    </div>
                  </div>
                  <ButtonLink href="/register" size="sm" variant="secondary" className="mt-5 w-full">
                    Start investing
                  </ButtonLink>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
          <p className="mt-4 text-[0.66rem] text-muted/70">
            Plan figures are illustrative demo configuration. Capital at risk; returns are not
            guaranteed.
          </p>
        </div>
      </section>

      {/* Why */}
      <section id="why" className="relative scroll-mt-24 border-t border-line/70 py-20">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
          <Reveal>
            <div className="lg:sticky lg:top-24">
              <Badge tone="teal">Why Fidelis</Badge>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Built like infrastructure.
                <br />
                <span className="text-gradient">Run like a product.</span>
              </h2>
              <p className="mt-4 max-w-md text-[0.95rem] leading-relaxed text-muted">
                We treat every balance change as a ledger event, every privileged action as an audit
                record and every client interaction as a relationship worth keeping.
              </p>
              <div className="mt-7 flex flex-wrap gap-2">
                {["SOC 2 aligned", "Encrypted at rest", "2FA everywhere", "Full audit trail"].map(
                  (t) => (
                    <span
                      key={t}
                      className="rounded-full border border-line bg-panel/60 px-3 py-1.5 text-[0.7rem] font-medium text-soft"
                    >
                      {t}
                    </span>
                  ),
                )}
              </div>
            </div>
          </Reveal>

          <Stagger className="grid gap-4 sm:grid-cols-2">
            {features.map((f) => (
              <StaggerItem key={f.title}>
                <div className="h-full rounded-2xl border border-line bg-panel/50 p-5 transition-colors hover:border-line-2">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal/10 text-teal ring-1 ring-teal/20">
                    <Icon name={f.icon} size={18} />
                  </span>
                  <h3 className="mt-4 font-display text-[0.98rem] font-bold text-white">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-[0.82rem] leading-relaxed text-muted">{f.desc}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="relative scroll-mt-24 border-t border-line/70 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-3xl border border-line bg-[linear-gradient(135deg,rgba(20,32,52,0.9),rgba(7,11,20,0.95))] p-8 sm:p-10">
              <div className="pointer-events-none absolute -right-24 -top-24 h-[320px] w-[320px] rounded-full bg-brand/20 blur-[100px]" />
              <div className="relative grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
                <div>
                  <Badge tone="brand">Security & compliance</Badge>
                  <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white">
                    Trust is an engineering decision.
                  </h2>
                  <p className="mt-3 max-w-md text-[0.92rem] leading-relaxed text-muted">
                    We build controls into the product rather than bolting them on — so security,
                    reconciliation and accountability are defaults, not promises.
                  </p>
                  <ButtonLink href="/register" className="mt-6">
                    Create your account
                  </ButtonLink>
                </div>
                <div className="grid gap-3">
                  {securityPoints.map((s) => (
                    <div
                      key={s.title}
                      className="flex items-start gap-4 rounded-2xl border border-line bg-panel/60 p-4"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-soft ring-1 ring-brand/20">
                        <Icon name={s.icon} size={18} />
                      </span>
                      <div>
                        <h3 className="text-[0.88rem] font-semibold text-white">{s.title}</h3>
                        <p className="mt-0.5 text-[0.78rem] leading-relaxed text-muted">{s.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="relative scroll-mt-24 border-t border-line/70 py-20">
        <div className="mx-auto max-w-4xl px-5 lg:px-8">
          <Reveal>
            <div className="text-center">
              <Badge tone="neutral">FAQ</Badge>
              <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Questions, answered.
              </h2>
            </div>
          </Reveal>
          <Faq />
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-line/70 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-3xl border border-brand/25 bg-[linear-gradient(120deg,rgba(30,52,92,0.7),rgba(9,20,34,0.9)_45%,rgba(12,44,40,0.7))] px-6 py-12 text-center sm:px-12">
              <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-brand/25 blur-[90px]" />
              <div className="pointer-events-none absolute -bottom-24 -right-16 h-64 w-64 rounded-full bg-teal/20 blur-[90px]" />
              <div className="relative">
                <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-brand-soft">
                  {BRAND.name}
                </p>
                <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  Start with a demo. Scale with confidence.
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-[0.92rem] leading-relaxed text-soft">
                  Open an account in minutes. Practise with virtual capital, explore every market and
                  upgrade when you are ready.
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <ButtonLink href="/register" size="lg">
                    Create free account
                    <Icon name="ArrowRight" size={17} />
                  </ButtonLink>
                  <ButtonLink href="/login" size="lg" variant="secondary">
                    Sign in
                  </ButtonLink>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
