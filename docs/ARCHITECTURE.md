# Architecture

Fidelis Markets is a Next.js 16 App Router application. The same domain layer backs the
client portal, the public marketing site and the staff back office; the UI never mutates
money directly.

## Request layers

```
Browser
  → src/proxy.ts                  request id, route guards, security headers, access log
  → src/app/**                     App Router pages and route handlers
  → src/lib/**                     domain services and provider adapters
  → src/db/**                      Drizzle schema, migrations, pool/PGlite client
  → PostgreSQL (or embedded PGlite in local dev/tests)
```

`src/instrumentation.ts` installs process-level error tracking. Structured logs are
newline-delimited JSON from `src/lib/logger.ts`; counters, latency histograms and a
bounded error ring buffer come from `src/lib/observability.ts`. `/api/health` exposes
them together with dependency checks.

## Money model

- All monetary values are integer cents.
- `postTransaction` accepts balanced entries only and rejects fractional or non-positive
  amounts.
- Idempotency keys make retries safe; concurrent posts with the same key produce one
  transaction.
- Balances are derived from `ledger_entries`; no mutable balance column is authoritative.
- Corrections are compensating transactions via `reverseTransaction` or an admin
  adjustment. Ledger history is never rewritten.
- Investment plans move cash into a user `locked` account. Payouts release principal and
  credit returns through the ledger.
- Demo trading uses a separate `demo_accounts` balance and is never mixed with cash.

## Identity and sessions

Client and staff identities use separate tables, cookies (`fm_user`, `fm_admin`) and
session audiences. Session tokens are random 256-bit values; only SHA-256 hashes are
stored. Cookies are browser-session cookies: no `expires` or persistent `maxAge`, so
closing the browser ends the session. Idle timeout, absolute lifetime and rotation are
enforced in `src/lib/auth/session-core.ts`.

Staff permissions are a role → permission matrix in `src/lib/rbac.ts`, enforced by
`requireStaffPermission` in pages and `guardApi` in admin APIs. Sensitive actions support
step-up re-authentication and optional maker/checker dual control. Impersonation is an
audited, explicitly started and ended "view as user" session with a visible banner.

## Providers

Interfaces and mock implementations live in `src/lib/providers/index.ts` for payments,
KYC, market data, execution, wallet, notifications and private storage. Selection is
centralised in `providers()`. A real vendor can replace a mock behind the same interface
without changing routes or domain services.

Storage uses a private Supabase bucket. Uploads go through server routes; the service
role key never reaches the browser. Signed URLs are short-lived and generated only after
authorisation.

## Migrations

Drizzle SQL lives in `drizzle/*.sql` and is inlined into
`src/db/migrations.generated.ts` at generation time. `src/db/migrate.ts` applies pending
files forward-only under a Postgres advisory lock. Runtime code never reads migration
files from disk, which keeps deployments portable.
