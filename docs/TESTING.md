# Testing

## Commands

```bash
npm run typecheck   # TypeScript, no emit
npm test            # Node test runner, one in-memory PGlite database per suite
npm run build       # production Next.js build
npm run smoke       # HTTP checks against a running, seeded server
```

`npm test` boots a real PostgreSQL engine (PGlite) and applies the real forward-only
migrations, so SQL constraints, triggers and transaction semantics are exercised rather
than mocked. Test files are isolated by using a separate in-memory database per suite.

## Coverage areas

- `tests/ledger.test.ts` — balance derivation, balanced-entry enforcement, integer-cent
  validation, idempotency, concurrent posting, sufficient funds and immutable
  compensating reversals.
- `tests/password.test.ts` — hashing and password policy.
- `tests/users.test.ts` — user creation, uniqueness, profile mapping.
- `tests/session.test.ts` — session creation, rotation, idle/absolute expiry, audience
  separation and revocation.
- `tests/rbac.test.ts` — role → permission matrix and super-admin coverage.
- `tests/validation.test.ts` — request schema validation.
- `tests/platform.test.ts` — settings, append-only audit and rate limiting.
- `tests/phase1.test.ts` — KYC lifecycle, deposits, withdrawals, transfers and ledger
  side effects.
- `tests/phase2.test.ts` — demo trading, investment plans, copy/bots and market catalog.
- `tests/phase3.test.ts` — loans, referrals, support and CMS.
- `tests/security.test.ts` — step-up, dual control, impersonation and token lifecycle.
- `tests/observability.test.ts` — metric aggregation, latency histograms, bounded error
  ring buffer and alert promotion.

## Smoke suite

`scripts/smoke.mjs` expects a running server and seeded database. It covers public pages,
client/staff login, route guards, core pages, deposit creation, admin RBAC separation,
2FA setup and logout. Run `npm run db:reset` first for deterministic data.

```bash
npm run db:reset
npm run build
npm start
# in another terminal
npm run smoke
```

Override the target with `SMOKE_BASE_URL=http://localhost:3001 npm run smoke`.

## Acceptance journeys to verify manually

1. Register → the app opens `/verify-email` with the one-time demo token already filled in
   (no email is sent) → verify → complete KYC → deposit → approve deposit → transfer →
   request withdrawal → issue/verify code → approve withdrawal. If you lost the token,
   enter the email on `/verify-email` and choose "New token"; the demo token is shown
   on screen again.
2. Place a demo trade → wait for expiry → confirm P&L and balance update.
3. Buy a plan with verified KYC → process payout at maturity → confirm principal release.
4. Apply for a loan → approve → disburse → pay a repayment.
5. Share a referral link → register a referred user → trigger qualifying activity →
   confirm commission in the bonus ledger.
6. Enable staff TOTP → turn on step-up and dual control → perform a financial approval
   with a second staff member → confirm audit trail.
7. Start impersonation → verify banner and audit records → end impersonation.
8. Attempt to read another tenant's data with a low-privilege staff role → confirm 403.
