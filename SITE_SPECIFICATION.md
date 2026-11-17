# IQ Trades Fusion — Site Specification

**Document type:** Product & technical specification
**Status:** Draft v1.0
**Date:** 2026-11-16
**Owner:** Product
**Build mode:** Demo / simulated funds now, architected for real money later

---

## 1. Purpose & Background

This document specifies a web platform modelled on the screens exported from
`iqtradesfusions.com` (branded **IQ Trades Fusion / IQ Trades Fusion Trading Limited**).

The platform is an online trading and investment portal with:

- A public marketing site
- A client application (dashboard, demo/live trading, copy trading, bots/signals)
- Investment "plans" (crypto, stocks, real estate) purchased as packages
- Wallet and funding flows (deposit, withdraw, internal transfer, wallet connect)
- Credit/loan applications
- Referral program, KYC, profile, support
- A full **admin back office** (compliance, finance, support, content, settings)

### 1.1 Delivery strategy

Build a **fully working demo** with simulated money and mock providers, but model every
financial action through a **double-entry ledger** and **provider adapters** so that
real payment rails, real KYC/AML vendors, and real/live execution can be integrated
later without a rewrite.

> **Critical:** The demo is a software/sandbox product. Anything involving real client
> funds, real investment returns, custody, copy/bot trading, or lending is a regulated
> activity in most jurisdictions. Legal, licensing, and compliance review must happen
> before any real-money launch. Marketing claims (e.g. fixed ROIs, "up to $3000/day")
> are illustrative UI copy in the demo and are **not** approved financial promises.

---

## 2. Goals & Non-Goals

### 2.1 Goals (demo phase)

1. Reproduce the look, navigation, and workflows of the reference screens.
2. Provide end-to-end user journeys: register → verify → KYC → fund → trade (demo) →
   invest in plans → withdraw → view history.
3. Provide an admin back office capable of driving every user-facing state
   (KYC approval, deposit/withdrawal review, plan publishing, loan decisions, etc.).
4. Prove the money/state model with a correct, auditable ledger.
5. Be structurally ready to swap mock providers for real ones.

### 2.2 Non-Goals (demo phase)

- Real fiat/crypto payment processing or custody
- Real broker/liquidity/exchange order execution
- Real KYC/AML screening decisions
- Regulatory reporting, statements of account with legal standing
- Mobile native apps (web responsive only; app later)
- Automated trading strategies with real market impact

---

## 3. Personas & Roles

### 3.1 Client (end user)

- Registers, verifies email/phone, completes KYC
- Funds account, trades (demo/live-simulated), buys investment plans
- Applies for credit, refers users, contacts support
- Views balances, portfolio, and transaction history

### 3.2 Admin / staff roles (RBAC)

| Role | Scope |
|---|---|
| **Super Admin** | All modules, platform settings, staff management, feature flags; destructive actions audited |
| **Compliance / KYC Officer** | KYC queue, document review, account restrictions, AML flags, audit view |
| **Finance / Operations** | Deposit & withdrawal approvals, payment proof review, reconciliation, manual ledger adjustments (dual control), plan payouts, loan disbursement, exports |
| **Support / Customer Care** | User lookup (limited PII), tickets, resend verification, unlock accounts, read-only transactions, issue withdrawal verification codes |
| **Marketing / Content** | CMS (home, FAQs, legal), banners/announcements, referral tiers, promos |
| **Trading / Risk** | Market/instrument config, order/trade/position oversight, copy-leader approval, bot/signal configuration, risk limits |
| **Read-only Auditor** | Audit logs, reports, exports; no mutations |

Permissions are a **role → permission matrix**, enforced **server-side on every
endpoint**. UI hiding is never the only control. Every privileged action writes an
audit record (actor, role, IP, action, target, before/after, timestamp).

---

## 4. Information Architecture

### 4.1 Public (unauthenticated)

| Route | Description |
|---|---|
| `/` | Home / marketing (mission, popular products, why choose us, FAQs, CTA) |
| `/about` | About, mission, team |
| `/products` | Product overview (cash products, leveraged, portfolios) |
| `/plans` | Public plan catalog (marketing view) |
| `/faq` | FAQ |
| `/legal/terms` | Terms of Service |
| `/legal/privacy` | Privacy Policy |
| `/legal/risk` | Risk Disclosure |
| `/legal/cookies` | Cookie Policy |
| `/contact` | Contact / support entry |
| `/login` | Sign in |
| `/register` | Sign up |

### 4.2 Client application (authenticated)

Sidebar navigation (as observed in reference screens):

```
OVERVIEW
  Dashboard
  Account Statement
PORTFOLIO & INVESTMENTS
  Investment Plans
    All Plans
    Stock Market
    Cryptocurrency
    Real Estate
  My Portfolio
  Performance History
TRADING & MARKETS
  Demo Trading (Practice)
  Live Markets
  Signals
  AI Trading Bots
  Trading History
WALLET & FUNDS
  Deposit Funds
  Withdraw Funds
  Internal Transfer
CREDIT & FINANCING
  Apply for Credit / Loan Application
  Credit History / Applied Loans
ACCOUNT MANAGEMENT
  Profile Settings
  Identity Verification
GROWTH & REWARDS
  Referral Program
SUPPORT & HELP
  Support Center
  Sign Out
```

Header (persistent): brand, account balance, live ticker (e.g. BTC, ETH), **Quick Trade**
dropdown, notifications, avatar menu.

### 4.3 Admin portal (authenticated, separate scope)

Base route `/admin` with distinct auth/session. Modules in §9.

---

## 5. Client Screen Specifications

Each screen below lists purpose, key data, primary actions, and states.

### 5.1 Home / Marketing (`/`)

- Hero: mission statement, primary CTA (Register / Login).
- "Popular products" carousel + "See all products".
- About / Educate / Empower / Evolve.
- Product categories: Stocks, ETF (investment products); Forex CFDs, Commodities,
  Staking, Forex options, Listed options (leveraged products).
- "Investment portfolios" (managed portfolios, risk-level targeting).
- CTA: "Join more than 1 million users…".
- "Why choose" cards: Focused on the Client, Range of Instruments, Easy & Convenient,
  Transparent & Fair.
- FAQ accordion (safety, forex basics, commodities, CFDs).
- Footer: Company (About, Careers, Team, Bot Trading, Register), Legal (Terms, Privacy,
  Risk Disclosure, Cookies).

### 5.2 Dashboard (`/dashboard`)

- Greeting + "investment dashboard overview".
- Account balance (header + card) and summary tiles:
  - Total Profit, Total Deposit, Account Balance, Available for Withdrawal, Total
    Withdrawal, Bonus (with "last period / all time" toggles and "last updated").
- Identity verification prompt ("Complete verification to access all features").
- Wallet connect promo card ("earn up to $3000/day" — demo copy; see §12).
- Quick action buttons: Demo Trade, Deposit, Withdraw, Invest.
- Market overview widget: BTC/USDT, ETH/USDT, EUR/USD, GBP/USD, AAPL, TSLA with price
  and change.
- Embedded chart + **Place a Trade** panel: asset, amount (USD), min/max, leverage,
  expiration → submit.
- Latest trades table.
- Referral teaser: personal referral link + Copy, summary table, "View All".
- Live market strip with instruments and % change.

**States:** unverified (gated cards), zero-balance empty states, loading skeletons.

### 5.3 Account Statement (`/account/statement`)

- Filterable statements of account activity (period, type), exportable.
- Reuses ledger data; read-only.

### 5.4 Investment Plans — catalog (`/investments/...`)

Tabs: All Plans, Stock Market, Cryptocurrency, Real Estate.

Each category page includes:
- Header/insight strip (market stats; illustrative).
- Plan cards with: tier name, minimum, duration (days), investment range, return rate,
  total expected return, welcome bonus (where applicable), an investment amount input
  constrained to the range, and computed "return" / "total return".
- "Invest" action → creates a plan subscription if funded and verified.

Observed plan families (values are seed/demo config, editable in admin):

- **Main / All Plans page:** Test Beginner Plan ($500–$2,999, 150% every 10 minutes,
  60 days), Standard Plan ($100–$25,000, 16% daily, 60 days), Basic Plan
  ($3,000–$29,999, 25% daily, 5 days), Business Plan ($100,000–$1,000,000, 3.1% daily,
  60 days) — plus the per-category plans below. Also shows "No Plans Available" empty
  state.
- **Crypto:** Starter ($50–$300, 14d, 2.0%), Growth ($300–$1,500, 21d, 3.5%), Premium
  ($1,500–$7,500, 30d, 5.5%), Elite ($7,500–$30,000, 45d, 8.0%).
- **Stock:** Starter ($100–$500, 30d, 1.5%), Growth ($500–$2,000, 45d, 2.5%), Premium
  ($2,000–$10,000, 60d, 4.0%), Elite ($10,000–$50,000, 90d, 6.0%).
- **Real Estate:** Starter ($200–$1,000, 90d, 1.2%), Growth ($1,000–$5,000, 120d, 2.0%),
  Premium ($5,000–$25,000, 180d, 3.5%), Elite ($25,000–$100,000, 365d, 5.0%).

Each card shows: ROI badge, plan name, minimum, min/max investment, return rate,
duration, an amount input, min/max bounds, and computed potential return. A plan
"Investment Guide" (choose plan → invest securely → earn returns) is displayed below.

> Plan math, terms, and ROI figures are **admin-configurable data**, not hardcoded.
> Legal review required before real-money use.

### 5.5 My Portfolio / Your Packages (`/investments/portfolio`)

- Summary: active plans, invested capital, current value, accrued/paid returns.
- List of purchased packages with status (active, maturing, matured, cancelled),
  start/end dates, next payout, actions (view details).
- Empty state: "No Investment Plans Found" + CTA to start investing.

### 5.6 Performance History (`/investments/performance`)

- Time-series of portfolio value / returns, period selector, breakdown by plan.

### 5.7 Demo Trading (`/trade/demo`)

- Demo balance card ($100,000 virtual, resettable), "risk free" banner.
- **Place Demo Trade** form: asset selector, trade direction (BUY/SELL with up/down
  descriptions), leverage (1x default; higher leverage warning), investment amount
  (max = demo balance), trade duration.
- Trade Summary (asset, leverage, amount, max risk) updating live.
- Trading tips panel (risk management, start small, leverage caution, practice).
- Demo account metadata (available balance, currency USD, mode Demo).

### 5.8 Demo Trading Dashboard (`/trade/demo/dashboard`)

- "DEMO MODE ACTIVE — RISK FREE" banner, virtual balance.
- Stats: total trades, win rate, total P&L, active trades.
- Quick actions (start demo trade, view history).
- Active demo trades table.

### 5.9 Trading History (`/trade/history`)

- Overview: total trades, wins, losses, buys, sells.
- Table of trades (instrument, side, size, entry/exit, P&L, status).
- Empty state: "No trading history".

### 5.10 Trading Markets (`/trade/markets`)

- Header: "Trading Markets — choose from thousands of trading instruments across
  multiple asset classes".
- Search box ("Search instruments…") and category tabs: Cryptocurrency, Stocks, Forex,
  Commodities, Bonds.
- Instrument tables grouped by class with columns **ASSET / PRICE / 24H CHANGE /
  VOLUME / ACTION**; each row has a trade action button.
- Observed class coverage/counts (seed data): **Cryptocurrency (50)**, **Stocks (39)**,
  **Forex (24)**, **Commodities (14)**, **Bonds (7)**.
  - Crypto examples: BTC, ETH, SOL, XRP, DOGE, ADA, LINK, WLFI, SUI, BNB, TRX, ENA,
    WETH, AVAX, BCH, AAVE, LTC, CBBTC, PEPE, APT, HYPE, WBTC, UNI, USDE, MNT, DOT,
    FIGR_HELOC, HBAR, SHIB, XLM, BGB, OKB, NEAR, TON, CRO, WSTETH, ETC, STETH, ICP,
    JITOSOL, PI, XMR, TAO, WBT, SUSDE, TKX, WEETH, WBETH, LEO, BUIDL.
  - Stocks: NVDA, MSFT, AAPL, AMZN, GOOGL, META, BRK.B, TSLA, JPM, WMT, LLY, V, ORCL,
    MA, NFLX, XOM, JNJ, HD, PG, BAC, CVX, KO, WFC, CSCO, CRM, UNH, DIS, MRK, T, PEP,
    VZ, TMO, C, BA, AMGN, ADBE, PFE, NKE, INTC.
  - Commodities: WTI, XAUUSD, BRENT, NGAS, COPPER, PLATINUM, PALLADIUM, CORN, WHEAT,
    SOYBEAN, COCOA, COFFEE, SUGAR, COTTON.
  - Forex: EURUSD, USDJPY, GBPUSD, AUDUSD, NZDUSD, EURGBP, EURJPY, GBPJPY, CHFJPY,
    EURCHF, EURAUD, AUDJPY, CADJPY, AUDCAD, AUDNZD, GBPAUD, GBPCHF, EURNZD, EURCAD,
    NZDJPY, USDMXN, USDZAR, USDHKD, USDINR.
  - Bonds: US10Y, US2Y, US30Y, DE10Y, JP10Y, UK10Y, FR10Y.
- **In demo:** prices/volume come from a market-data provider (display only); fills are
  simulated. **Later:** execution via broker/exchange adapter with margin/risk engine;
  environment clearly distinguished (demo vs live).

### 5.11 Copy Trading (`/trade/copy`)

- Dashboard: active copies, total invested, current value, total P&L, ROI.
- "Start Copy Trading" / "Browse Experts" / "Refresh".
- Expert directory: performance, risk, history; follow/allocate/stop.
- Risk controls: max allocation, stop-loss limits.
- How it works (3 steps).
- Empty state for new users.

### 5.12 Signals (`/trade/signals`) and AI Trading Bots (`/trade/bots`)

**Signals:** subscription tiers (price/month, advertised success rate, feature list:
real-time notifications, expert analysis, 24/7 support). Subscribe → entitlement;
signal feed UI. Demo content is sample/simulated.

**AI Trading Bots (`/trade/bots`):**
- Hero: "AI-Powered Trading — invest in AI-powered trading bots that work 24/7".
- "My Bot Investments" section (user's bot allocations) + "Available Trading Bots".
- Category filters: All Bots, Forex, Crypto, Stocks, Commodities (plus other classes).
- Bot cards contain: name, **success rate**, tier badge (Pro / Elite / Quick /
  Supreme), category, description, **daily profit %**, **duration (days)**, **investment
  range**, and **trading pairs** (e.g. EUR/USD, GBP/USD, USD/JPY).
- Observed seed bots include: ForexMaster (Forex, 87%), CryptoGain (Crypto, 82%),
  StockTrader (Stocks, 89%), GoldRush (Commodities, 84%), IndexMaster (Indices, 86%),
  ScalpMaster (Forex, 79%), AI Quant (Crypto, 88%), AlgoTrader (Crypto, 91%),
  DeFi Yield Hunter (Crypto, 88%), Forex Precision (Forex, 93%), Weather AI
  (Commodities, 87%), Momentum Master (Stocks, 89%), Futures Pro (Commodities, 83%),
  Gamma Scalper (Options, 85%), Arbitrage Bot (Indices, 95%), Bond Yield Hunter (Bonds,
  92%), AI Sentiment Trader (Mixed, 86%), Volatility Surface Bot (Volatility, 88%),
  Global Macro Beast (Mixed, 80%).
- In demo: allocations are simulated; success rates/profit figures are illustrative
  seed data. Admin controls catalog, pricing, visibility, and entitlements.

### 5.13 Deposit Funds / Fund Your Account (`/wallet/deposit`)

- Quick amounts ($100, $500, $1,000, $5,000) and custom amount.
- Payment method select (e.g. USDT, Ethereum, Bitcoin in demo).
- Guidance steps (choose method → enter amount → complete payment).
- Creates a **deposit intent** and routes to payment screen/history.

### 5.14 Make Payment (`/wallet/deposit/pay`)

- 3-step indicator: Payment Method → Send Payment → Confirmation.
- Payment details: method, amount (exact-amount warning), wallet address + copy, QR,
  network (e.g. ERC20).
- Upload payment proof (PNG/JPG/GIF up to 10MB) and submit.
- Security/processing/support reassurance copy.
- On submit → deposit request enters **pending review**; admin confirms in demo.

### 5.15 Withdraw Funds (`/wallet/withdraw`)

- Method selection and amount entry.
- **Security gating:** additional verification required; **withdrawal verification
  code required** — user obtains code from support (as per reference screens);
  enter code to proceed.
- Creates withdrawal request → admin review/approval → simulated settlement.
- Limits, fees, and availability checks (verified status, withdrawable balance).

### 5.16 Internal Transfer / Send Funds to a Friend (`/wallet/transfer`)

- Available balance display.
- Form: recipient email or username, amount (minimum $50), fee (0% in demo).
- Validations: recipient exists, sufficient balance, limits, no self-transfer.
- Posts a balanced ledger transfer (debit sender, credit recipient).

### 5.17 Wallet Connect (`/wallet/connect`)

- Explains reward program and eligibility (demo copy).
- Wallet provider options (MetaMask, Trust Wallet, Coinbase, Others).
- **Security requirement:** never request or store seed/recovery phrases. Use standard
  non-custodial connect/sign flows only, and only when truly required. In demo, this
  can be a simulated connect with explicit "demo only" labeling.

### 5.18 Transaction History (`/transactions`)

- Tabs: Deposits, Withdrawals, Others (transfers, plan payouts, bonuses, adjustments).
- Search and filters, status badges (pending/processing/completed/failed/rejected).
- Empty states with helpful copy.
- Read-only view of ledger.

### 5.19 KYC / Identity Verification (3 steps)

Step 1 — **Personal Info:** first/last name, email, phone, date of birth, optional
social handle. Warning that data must match ID and cannot be edited after submission.

Step 2 — **Address:** street, city, state/province, country/nationality; must match
supporting documents.

Step 3 — **Documents:** document type (passport / national ID / driver's license),
front and back upload (PNG/JPG ≤10MB), requirements checklist, accuracy confirmation
and agreement to terms/privacy.

- Progress indicator "Step X of 3".
- Submit → status `submitted` / `in_review`; admin approves/rejects with reason;
  user sees status and can resubmit if rejected.
- Privacy/encryption messaging; documents stored encrypted with access logging.

### 5.20 Verify Your Account (`/verify`)

- Gate screen: "Verification Required", CTA to complete KYC, Learn More,
  support options (live chat/email, 24/7).

### 5.21 Profile Settings (`/profile`)

- Personal info: full name, phone, email (locked), country, username (locked).
- Security settings (password change, 2FA enablement).
- Recent activity (logins with IP and time, profile updates).
- Sign out.

### 5.22 Loan Application / Apply for Credit (`/credit/apply`)

- Highlights: competitive rates (from X% APR), quick approval (24–48h), secure process.
- Form: loan amount (min $1,000), duration, credit facility type, monthly net income,
  purpose (min 50 characters), terms acceptance.
- Submit → `pending` → admin review/decision.
- Support links (contact support, brochure).

### 5.23 Applied Loans / Credit History (`/credit/history`)

- Summary: total applications, approved, pending, total value.
- Table/filters ("All Status", "All Time").
- Empty state: "No Loan Applications".

### 5.24 Referral Program (`/referrals`)

- Stats: total referrals, total earnings, level, referred by.
- Referral tools: link + copy, referral ID.
- How it works (share → join → earn).
- Tiers: Starter (0–9, 5%), Bronze (10–24, 7%), Silver (25–49, 10%), Gold (50–99, 12%),
  Elite (100+, 15%).
- My referrals list; commission attribution from referred users' activity.

### 5.25 Support Center (`/support`)

- Email support card with address.
- Contact form: name, email, message (max 1000 chars), submit → ticket.
- Response expectation messaging.
- Later: live chat integration.

### 5.26 Localization

- UI must support multiple locales. Reference includes an Estonian dashboard
  (`Konto juhtpaneel`), so i18n is required from the start (EN first; ET next).
- All user-facing strings externalized; locale-aware number/date/currency formatting.

---

## 6. Functional Requirements by Domain

### 6.1 Identity & access

- Email/password registration with email verification; phone verification optional.
- Password reset; session management; optional TOTP 2FA.
- Account states: `pending_verification`, `active`, `restricted`, `suspended`, `closed`.
- RBAC for staff; user/admin sessions are **separate audiences**.

### 6.2 Ledger (source of truth)

- **Double-entry** ledger; every money movement creates balanced entries.
- Account types per user: available cash, locked (in plans/positions), bonus, receivable
  (loans), etc. Platform-side accounts for fees, payouts, clearing.
- UI balances are **derived**; never edited directly.
- Corrections are compensating entries only; history is immutable.
- Idempotency keys on all money-moving commands.

### 6.3 KYC

- Multi-step application with drafts, validation, document upload.
- Status machine: `draft → submitted → in_review → approved | rejected → resubmitted`.
- Gating rules: which features require `approved` (withdrawals, live trading, plans,
  loans as configured).
- Provider adapter: `KycProvider` (mock now; vendor later). Webhook-driven status later.

### 6.4 Funding

- `PaymentProvider` adapter: `createDepositIntent`, `confirmDeposit`, `createPayout`,
  `getStatus` (mock now).
- Deposit intents with method, amount, reference/address, expiry, proof upload.
- Withdrawal requests with verification-code step, approval workflow, payout simulation.
- Reconciliation view for finance; duplicate/abuse detection hooks.

### 6.5 Trading

- `MarketDataProvider`: quotes, candles, streaming.
- `ExecutionProvider`: place/cancel/fill; demo implementation simulates slippage/fills.
- Order model supports market and timed/duration trades with leverage; position and P&L
  calculation per instrument.
- Separate `demo` and `live` contexts (distinct accounts/positions).
- Risk controls: max leverage, margin checks (live-ready), exposure limits.

### 6.6 Copy trading

- Leader profiles, performance windows, follower subscriptions, allocation, mirroring
  rules, stop conditions, fee model (configurable, zero in demo).
- Admin approval of leaders; dispute/risk flags.

### 6.7 Bots & signals

- Subscription plans/entitlements, feature gating, sample feed in demo, admin-managed
  catalog and pricing.

### 6.8 Investment plans

- Plan catalog configurable per category (min/max, term, rate, bonus, payout cadence).
- Subscriptions lock principal; scheduled accrual/payout jobs; maturity release.
- Admin can approve/cancel/adjust within policy (audited).

### 6.9 Loans

- Application intake, underwriting notes, decision workflow, terms, disbursement to
  ledger, repayment schedule and tracking (demo: simulated).

### 6.10 Referrals

- Unique link/ID, attribution on signup, tier calculation, commission events from
  qualifying activity, earnings ledger account, payout handling, fraud checks.

### 6.11 Notifications

- In-app notifications + email; events for verification, KYC status, deposit/withdrawal
  status, trade fills, plan payouts, loan decisions, support replies.

### 6.12 Support

- Contact form → ticket; threaded replies; statuses/SLA; canned responses; email
  integration; live chat later.

---

## 7. Non-Functional Requirements

- **Security:** TLS everywhere; encryption at rest for PII/KYC docs; secrets management;
  OWASP-aligned; rate limiting; CSRF/XSS/SQLi protections; least-privilege DB users.
- **Performance:** dashboard interactions p95 < 1.5s (API), price stream updates within
  ~1s; pagination on all lists.
- **Availability:** target 99.9% for the app; graceful degradation if market data fails.
- **Auditability:** immutable audit log for privileged actions and sensitive data access.
- **Observability:** structured logs, metrics, tracing, alerting; error tracking.
- **Accessibility:** WCAG 2.1 AA for core flows; keyboard navigation.
- **Responsive:** mobile-first layouts for all client screens.
- **i18n:** externalized strings, locale formatting, RTL-ready structure (future).
- **Data retention:** configurable retention for KYC/payment documents per jurisdiction.

---

## 8. Data Model (core entities)

```
users(id, email, phone, password_hash, status, locale, created_at, ...)
user_profiles(user_id, first_name, last_name, dob, country, address..., username)
sessions(id, user_id, token_hash, ip, user_agent, expires_at, revoked_at)
mfa_secrets(user_id, secret, enabled_at)
roles / permissions / role_permissions / staff_users / staff_roles
kyc_applications(id, user_id, status, submitted_at, decided_at, reviewer_id, reason)
kyc_documents(id, application_id, type, side, storage_key, mime, uploaded_at)
accounts(id, owner_type[user|platform], owner_id, currency, kind)
ledger_transactions(id, type, idempotency_key, reference, created_by, created_at)
ledger_entries(id, transaction_id, account_id, direction, amount, currency, meta)
deposit_requests(id, user_id, method, amount, status, proof_key, reference, ...)
withdrawal_requests(id, user_id, method, amount, status, verification_code_ref, ...)
transfers(id, from_user, to_user, amount, fee, status)
instruments(id, symbol, name, class, currency, tick_size, ...)
orders(id, user_id, context[demo|live], instrument_id, side, qty, price, leverage,
       duration, status, created_at)
trades(id, order_id, fill_price, qty, pnl, fee, executed_at)
positions(id, user_id, context, instrument_id, qty, avg_price, unrealized_pnl)
plans(id, category, name, min_amount, max_amount, duration_days, rate, bonus, active)
plan_subscriptions(id, user_id, plan_id, principal, status, start_at, end_at)
plan_payouts(id, subscription_id, amount, scheduled_at, paid_at, status)
copy_leaders(id, user_id, status, performance_json, approved_by)
copy_subscriptions(id, follower_id, leader_id, allocation, status, started_at)
bot_products(id, name, price, features_json, active)
bot_subscriptions(id, user_id, product_id, status, period_start, period_end)
loans(id, user_id, amount, duration, facility_type, income, purpose, status, terms_json)
loan_repayments(id, loan_id, due_at, amount, paid_at, status)
referrals(id, referrer_id, referee_id, created_at)
referral_events(id, referral_id, type, amount, status)
support_tickets(id, user_id, subject, status, created_at, assignee_id)
support_messages(id, ticket_id, author_type, body, created_at)
notifications(id, user_id, type, payload_json, read_at, created_at)
audit_events(id, actor_id, actor_role, action, target_type, target_id, before, after, ip,
             created_at)
settings(key, value_json, updated_by, updated_at)
cms_pages / cms_sections / faqs / legal_documents
```

---

## 9. Admin Back Office Specification

### 9.1 Admin authentication & session

- Separate login at `/admin/login`, separate session audience/cookie namespace.
- **Mandatory TOTP 2FA** for staff; strong password policy; account lockout.
- Session controls: short idle timeout, absolute lifetime, refresh rotation, device list
  with revoke, admin login history.
- **Step-up authentication** for sensitive actions (withdrawal approval, ledger
  adjustments, role/permission changes).
- Optional IP allowlist/VPN requirement for Finance and Compliance roles.
- Impersonation = explicit "view as user" with banner and full audit logging; never a
  silent login.

### 9.2 Admin modules

1. **Dashboard:** KPIs (new users, KYC backlog, pending deposits/withdrawals, trade
   volume, active plans, pending loans, open tickets), alerts, recent audit activity.
2. **Users & Accounts:** search, profile/status, verification state, notes, restrictions,
   force logout, view-as-user.
3. **KYC Review:** queue, document viewer, approve/reject with reasons, request
   resubmission, status sync, document-access logging.
4. **Deposits:** pending payments, proof/QR/reference view, match/confirm/decline,
   manual credit with dual approval, duplicate detection.
5. **Withdrawals:** approve/hold/reject, issue/verify withdrawal codes, payout method
   references, limits/fees, status history, maker/checker.
6. **Transactions & Ledger:** search, double-entry detail, compensating corrections,
   CSV export.
7. **Plans & Packages:** CRUD, publish/unpublish, purchase approvals, payout processing,
   maturity handling.
8. **Trading Oversight:** instruments, demo limits, orders/trades/positions, trade
   history, copy-leader approval, copy subscriptions, bot/signal products.
9. **Loans:** application queue, underwriting notes, approve/reject/terms, disbursement,
   repayment tracking.
10. **Referrals:** referral tree, tier config, earnings adjustments, fraud review.
11. **Support:** ticket inbox, assignment, canned replies, SLA, announcements.
12. **Content / CMS:** home sections, product copy, FAQs, legal documents, banners,
    localized content.
13. **Settings:** payment methods/addresses (demo), currencies, fees/limits, verification
    requirements, feature flags, `DEMO_MODE`, maintenance mode.
14. **Reports & Exports:** daily/monthly summaries, deposits/withdrawals, KYC throughput,
    plan liabilities, referral payouts, loan book, audit exports.
15. **Audit & Security:** immutable audit log, admin session management, permission
    matrix editor.

### 9.3 Admin API & separation

- Admin endpoints under `/api/admin/*`, guarded by staff RBAC middleware + step-up where
  required.
- Same database and domain services as client API, but strict authorization and audit.
- Financial mutations route through the ledger service with idempotency and approval
  policies.

---

## 10. API Surface (outline)

### 10.1 Auth (client)

```
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/refresh
POST /api/auth/verify-email
POST /api/auth/forgot-password
POST /api/auth/reset-password
POST /api/auth/2fa/enable | /verify | /disable
```

### 10.2 Client resources

```
GET/PATCH /api/me
GET  /api/dashboard/summary
GET  /api/markets            GET /api/markets/:symbol
WS   /ws/prices
POST /api/orders             GET /api/orders
GET  /api/trades
GET/POST /api/demo/account   POST /api/demo/reset
GET  /api/plans              POST /api/plans/:id/subscribe
GET  /api/subscriptions
POST /api/deposits           POST /api/deposits/:id/proof
POST /api/withdrawals        POST /api/withdrawals/:id/verify-code
POST /api/transfers
GET  /api/transactions
POST /api/kyc                POST /api/kyc/documents
GET  /api/kyc/status
GET  /api/credit/applications   POST /api/credit/applications
GET/POST /api/referrals
POST /api/support/tickets    POST /api/support/tickets/:id/messages
POST /api/copy/subscriptions  GET /api/copy/leaders
POST /api/bots/subscriptions
```

### 10.3 Admin resources

```
POST /api/admin/auth/login | /refresh | /logout | /2fa/*
GET  /api/admin/dashboard
GET  /api/admin/users            GET/PATCH /api/admin/users/:id
GET  /api/admin/kyc              POST /api/admin/kyc/:id/decision
GET  /api/admin/deposits         POST /api/admin/deposits/:id/decision
GET  /api/admin/withdrawals      POST /api/admin/withdrawals/:id/decision
GET  /api/admin/ledger           POST /api/admin/ledger/adjustments
CRUD /api/admin/plans
GET  /api/admin/orders | /trades | /positions
CRUD /api/admin/loans            POST /api/admin/loans/:id/decision
CRUD /api/admin/referrals/config
GET  /api/admin/tickets          POST /api/admin/tickets/:id/reply
CRUD /api/admin/cms/*
GET/PATCH /api/admin/settings
GET  /api/admin/audit
GET  /api/admin/reports/*
```

---

## 11. Provider Adapters & Integrations

Interfaces shipped with **mock implementations** now:

| Adapter | Mock behavior | Real-wiring later |
|---|---|---|
| `PaymentsProvider` | Create intents, auto/manual confirm, simulate payouts | Stripe/bank/crypto gateway |
| `KycProvider` | Store docs, admin-driven status | Sumsub/Onfido/Veriff + webhooks |
| `MarketDataProvider` | Cached quotes + synthetic candles or real public feed | Licensed vendor |
| `ExecutionProvider` | Simulated fills/slippage | Broker/liquidity/exchange API |
| `WalletProvider` | Simulated connect | Standard connect/sign; never seed phrases |
| `NotificationProvider` | In-app + queued email to dev sink | SendGrid/Postmark, Twilio, push |
| `StorageProvider` | Local/S3-compatible | S3/Blob with encryption & lifecycle |

---

## 12. Demo Mode Rules

- Global `DEMO_MODE` flag + visible "Demo / Sandbox" banner.
- All deposits/withdrawals simulated; explicit "no real funds" notices.
- Market data may be real for display; **fills are simulated**.
- KYC decisions are administrative; not legally valid identity verification.
- Wallet connect is simulated/sandboxed; **never** collect seed/recovery phrases.
- Referral/bot/signal/ROI figures are illustrative config, not financial promises.
- Admin back office operates the same state machines as production would.
- No real regulated marketing claims in production copy until legally approved.

---

## 13. Security & Compliance Requirements

### 13.1 Baseline (demo)

- Encrypted transport/storage; secrets in a secret manager; least privilege.
- Strict input validation and output encoding; rate limits on auth and money endpoints.
- Idempotency and audit trails on all financial mutations.
- KYC document access restricted and logged.
- Admin hardening per §9.1.

### 13.2 Required before real money

- Jurisdiction-specific licensing/permissions and legal review of all products.
- Formal KYC/AML program: identity verification, sanctions/PEP screening, transaction
  monitoring, SAR/STR workflows, record retention.
- Custody and segregation model, reconciliation controls, external audit.
- Complaints handling, disclosures, risk warnings, investment suitability where needed.
- Independent security testing/pen test and incident response plan.
- Terms/privacy/risk documents reviewed by counsel for target markets.

---

## 14. Tech Stack

- **Frontend:** Next.js + React + TypeScript; Tailwind/component system; charting
  (lightweight-charts or TradingView widget as licensed); i18n framework; form/validation.
- **Backend:** Node.js + NestJS (or comparable modular framework) + TypeScript; REST +
  WebSockets; background workers/queues.
- **Database:** PostgreSQL; **Redis** for cache/sessions/queues/rate limits.
- **Storage:** S3-compatible (KYC docs, payment proofs, CMS assets).
- **Auth:** sessions/JWT with separate audiences for client and admin; TOTP 2FA.
- **Infra:** containers, IaC, CI/CD, staging/prod, monitoring/tracing/alerting, backups.
- **Testing:** unit, integration, e2e (critical money flows), load tests for market data.

---

## 15. Delivery Roadmap

**Phase 0 — Foundations**
Repo/tooling, CI, environments; user & admin auth; RBAC + audit log; DB schema/migrations;
ledger primitives; `DEMO_MODE`; dashboard + admin shells; seed data; i18n scaffold.

**Phase 1 — Money & KYC (thin vertical slice)**
Client: KYC 3-step, deposit/make-payment, withdrawal with code gating, internal transfer,
transaction history. Admin: KYC queue, deposit/withdrawal review, ledger viewer.
Acceptance: a user can register → verify → KYC → deposit (mock) → transfer → withdraw
(mock) with correct ledger and admin decisions.

**Phase 2 — Trading**
Market data display + charts, demo trading engine and dashboard, trading history.
Admin: instruments, order/trade oversight, demo limits.
Then copy trading (leaders, subscriptions, mirroring simulation) and bot/signal
subscriptions. Admin: leader approval and product config.

**Phase 3 — Plans, Loans, Referrals, Support, CMS**
Plan catalog + subscriptions + payouts; loan applications + decisions; referral program
and tiers; support tickets; CMS for public pages; admin modules for each.

**Phase 4 — Hardening & Reports**
Step-up auth, dual control, comprehensive reports/exports, observability, accessibility,
QA, documentation, deployment runbooks.

**Rough effort (small team):** ~8–14 weeks for a solid demo MVP including the back
office, staged so client-facing flows are usable earlier and admin depth grows after.

---

## 16. Acceptance Criteria (demo MVP)

1. New user completes registration, email verification, and 3-step KYC.
2. Admin approves KYC and the user gains gated features.
3. User makes a mock deposit (with proof upload), admin confirms, ledger and history are
   accurate.
4. User places a demo trade; position, P&L, and history are correct; demo balance updates.
5. User buys a plan package; it appears in My Portfolio; admin can process a payout.
6. User requests a withdrawal; verification-code gate and admin approval work end-to-end.
7. Internal transfer between two users posts a balanced ledger transaction.
8. Referral link attributes a signup and accrues commission per tier (demo).
9. Loan application is submitted, admin decides, status reflects in Credit History.
10. Admin RBAC, 2FA, audit logging, and session controls enforce least privilege.
11. All money mutations are idempotent, auditable, and reversible only via compensating
    entries.
12. English UI complete; localization framework ready for Estonian.

---

## 17. Open Questions

1. Target launch jurisdictions and licensing path (affects KYC/AML, payments, product
   rules).
2. Exact real payment methods and providers for later.
3. Whether "live" markets in the demo should display real prices (and from which vendor).
4. Copy trading/bots/signals: keep in demo scope or defer to a later phase?
5. Plan semantics: fixed ROI vs profit-sharing; payout cadence; maturity/withdrawal rules.
6. Loan product terms (rates, durations, facilities) and whether they are in demo scope.
7. Multi-language priority (EN + ET first? others?).
8. Brand/design system source (fonts, colors, logo assets) and any trademark constraints.
9. Hosting region and data-residency requirements.
10. Admin staffing model (who approves money movements; dual-control requirement).

---

## 18. Glossary

- **Ledger:** double-entry record of all value movements.
- **Plan/package:** an investment product subscription with principal, term, and returns.
- **Demo context:** simulated trading/funding environment; no real funds.
- **Live context:** real-money trading (out of demo scope; adapter-ready).
- **KYC:** Know Your Customer identity verification.
- **RBAC:** role-based access control.
- **Maker/checker:** two-person approval for financial actions.
- **Step-up auth:** re-authentication for sensitive operations.
