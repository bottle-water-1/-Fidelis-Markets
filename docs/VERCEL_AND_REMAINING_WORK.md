# Remaining Build Work

Status: planning/reference only. This file lists remaining work for the Fidelis Markets site.

## 1. Live/production integrations (blocked by design)

The app is demo-first and fail-closed in live mode (`PROVIDER_MODE=live` throws until real adapters are installed).

- [ ] Real payments adapter (deposit intents, confirmations/webhooks, payouts).
- [ ] Real KYC/AML provider integration and webhook handling.
- [ ] Real market-data provider/streaming.
- [ ] Real execution/order-routing provider.
- [ ] Real wallet connect/signing provider (current flow uses mock address/signature).
- [ ] Real email/SMS notification provider (current email path is a dev log sink).
- [ ] Complete legal/compliance review before any real-money launch.

## 2. Automation / background jobs

Data models and some manual/admin actions exist, but scheduled/background processing is incomplete.

- [ ] Scheduled plan payout/accrual processing (daily/weekly/monthly/end cadence).
- [ ] Scheduled loan repayment due/overdue processing.
- [ ] Scheduled maturity/subscription state transitions and related notifications.
- [ ] Background worker/cron strategy with idempotent job keys.
- [ ] Operational monitoring/alerts for failed jobs.

## 3. Copy trading / bots / signals depth

Basic catalog/subscription UI exists, but behavior is thinner than the spec.

- [ ] Actual copy-trade mirroring simulation/engine.
- [ ] Risk controls: max allocation, stop-loss, stop conditions.
- [ ] Leader performance windows/history.
- [ ] Signal generation/publishing workflow (admin UI or system job).
- [ ] Real-time/refreshing signal feed UI.
- [ ] Bot performance tracking beyond static catalog metrics.

## 4. CMS/legal wiring

Admin CMS/legal data exists, but public rendering is not fully DB-backed.

- [ ] Wire public legal pages (`src/app/legal/[doc]/page.tsx`) to published CMS/legal DB rows.
- [ ] Decide whether marketing sections should render from CMS sections.
- [ ] Keep safe fallback content when CMS rows are missing.

## 5. Notifications / production email

- [ ] Configure real ESP (Resend/SendGrid/SES/etc.) behind the notification provider.
- [ ] Verify password reset delivery in production.
- [ ] Verify verification-email flow in production.
- [ ] Verify KYC/deposit/withdrawal/support notification delivery and templates.

## 6. Reporting / exports

- [ ] Expand admin exports beyond ledger CSV (users, KYC, deposits/withdrawals, trades, loans, support).
- [ ] Add date filters and operational report views where needed.
- [ ] Define audit-safe CSV/export permissions and logging.

## 7. i18n production strategy

- [ ] Full-site translation currently depends on a translation proxy; live mode disables proxy (`translationProxyEnabled=false`).
- [ ] Choose a production-safe translation strategy (prebuilt catalogs, approved provider, or limited supported locales).
- [ ] Expand static catalogs beyond EN/ET if required.

## 8. Security/ops hardening for production

- [ ] Enforce/verify staff TOTP in production.
- [ ] Verify staff IP allowlist policy where required.
- [ ] Rotate any secrets exposed during setup.
- [ ] Confirm backup/restore for DB and uploads.
- [ ] Confirm audit log coverage for all money/admin actions.

## 9. Verification gaps / cleanup

- [ ] Client-authenticated hosted mobile spot-check on a real phone for `/dashboard`, `/trade/demo/dashboard`, `/trade/bots`, `/trade/copy`, `/wallet/deposit`.
- [ ] Add a safe non-destructive hosted smoke mode/script (current `scripts/smoke.mjs` is destructive/mutating and guarded against remote use).
- [ ] Remove orphaned KYC PNG on Railway volume if still present.
- [ ] Fix known non-blocking Turbopack tracing warnings in `src/lib/storage.ts`.

## 10. Open product decisions

From `SITE_SPECIFICATION.md` §17:

- [ ] Target launch jurisdictions and licensing path.
- [ ] Real payment methods/providers.
- [ ] Whether live markets display real prices and from which vendor.
- [ ] Copy trading/bots/signals scope.
- [ ] Plan semantics (fixed ROI vs profit-sharing, payout cadence, maturity/withdrawal rules).
- [ ] Loan product terms.
- [ ] Multi-language priority.
- [ ] Brand/design system source and trademark constraints.
- [ ] Hosting region and data-residency requirements.
- [ ] Admin staffing model / dual-control requirement.
