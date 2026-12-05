# Fidelis Markets

A full-stack **demo** trading and investment platform: public marketing site, client
portal and staff back office, running on simulated money. Built with Next.js 16 (App
Router), React 19, TypeScript, Tailwind CSS v4 and Framer Motion.

Every monetary action is modelled as a balanced double-entry ledger transaction with
integer cents and idempotency keys. Provider interfaces keep payments, KYC, market data,
execution, wallet, notifications and storage swappable for real vendors later.

> **Demo notice.** All balances, prices, fills, KYC decisions and payouts are simulated.
> No real funds are held or moved. High-yield figures and earning claims are illustrative
> UI copy, not financial advice. Wallet flows never ask for seed or recovery phrases.

---

## Quick start

```bash
npm install
npm run db:reset    # create schema + rich demo data
npm run dev         # http://localhost:3000
```

No database server, Docker or native binaries are required: by default the app runs on
**PGlite**, a real PostgreSQL engine compiled to WebAssembly, stored in `data/pglite`.

### Seeded sign-in

| Portal | URL | Email | Password |
| --- | --- | --- | --- |
| Client | `/login` | `godswill@fidelismarkets.demo` | `Password123!` |
| Staff | `/admin/login` | `admin@fidelismarkets.demo` | `Admin123!Demo` |

Only the super admin is seeded. Create additional staff from `/admin/staff` with least
privilege. Demo data includes clients across several countries, KYC states, ledger
postings, plans, bots, signals, instruments, tickets and audit events.

---

## Configuration

Copy `.env.example` to `.env` and adjust. The only required switch for a hosted database
is `DATABASE_URL`.

### Runtime modes

| Mode | Settings | Behaviour |
| --- | --- | --- |
| Demo (default) | `PROVIDER_MODE=mock`, `DEMO_MODE=true` | All providers are simulated. The local demo works with PGlite and may show demo verification tokens/codes through the explicit demo sink. |
| Live (fail-closed) | `PROVIDER_MODE=live`, `DEMO_MODE=false`, real `DATABASE_URL` | Demo token/code responses are suppressed. `providers()` throws until real payment, KYC, market data, execution, wallet and notification adapters are installed. State changes require a same-origin browser request, detailed health probes require `HEALTH_PROBE_TOKEN`, and arbitrary UI text is never forwarded to the public translation proxy. |

Live mode is a technical gate, not a real-money launch. Licensing, KYC/AML, custody,
legal review, disclosures and audits are still required; see `SITE_SPECIFICATION.md` §13.2.

| Variable | Purpose |
| --- | --- |
| `PROVIDER_MODE` | `mock` (default) or `live`. Live fails closed until real adapters exist. |
| `DATABASE_URL` | PostgreSQL connection string. Omit to use local PGlite; required in live mode. |
| `HEALTH_PROBE_TOKEN` | Enables detailed health probes in live mode via `x-health-token` or `?token=`. Leave unset to disable them. |
| `PGSSL` | `true` / `false`. Defaults to on for non-localhost hosts. |
| `PG_POOL_MAX` | Connection pool size (default `5`). |
| `AUTO_MIGRATE` | Run migrations on connect (default `false`; prefer `npm run db:migrate` on deploy, or `true` for a single-instance host such as Railway). |
| `PGLITE_DIR` | Local PGlite data directory (default `data/pglite`). |
| `DEMO_UPLOAD_DIR` | Mock-mode document directory (default `data/demo-uploads`). On a host with a persistent disk, point this at the volume. |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Private Supabase Storage credentials. |
| `SUPABASE_STORAGE_BUCKET` | Private bucket name (default `fidelis-documents`). |
| `DEMO_MODE` | Must be `true` with `PROVIDER_MODE=mock` and `false` in live mode. Safe default is demo. |
| `PORT` | Production server port (default `3000`). |

The app is host-agnostic: standard `next build` / `next start`, no vendor SDKs beyond
storage. Supabase, Neon, Railway, Fly.io and a plain VPS all work.

```bash
# .env for a hosted Postgres
DATABASE_URL="postgresql://postgres.[project]:[password]@[host]:6543/postgres"
PGSSL="true"

npm run db:migrate
npm run db:seed
npm run build && npm start
```

For the chosen Railway deployment — a persistent volume for mock-mode documents,
Supabase Postgres, migrations and a free HTTPS hostname — follow
[`docs/DEPLOY_RAILWAY.md`](docs/DEPLOY_RAILWAY.md).

Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser; uploads are proxied through
server routes and signed URLs are short-lived.

### Localisation

The bottom-left picker lists every ISO 639-1 and ISO 639-3 language (7,863 codes;
type to search beyond the common set). Selecting a language translates the entire
visible interface — public pages, client portal and back office — through
`POST /api/translate`, a cached and rate-limited server proxy to a public
translation endpoint. Translations are cached in the browser and on the server, so
repeat visits are instant. On a first visit the app detects the device language
from `navigator.language` and saves it in the `fm_locale` cookie; an explicit choice
always wins afterwards.

Ten languages the online provider cannot translate (`nn`, `rm`, `sc`, `an`, `wa`,
`ia`, `ie`, `io`, `vo`, `kw`) have hand-written offline catalogues covering 80
high-frequency interface strings (navigation, buttons, status labels, table columns
and common form fields). The translation endpoint checks these catalogues first and
never calls the online provider for those locales; strings outside the core set stay
in English. English is the source text and remains visible for any language when the
translation service is unavailable, so the demo is still usable offline.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server. |
| `npm run build` / `npm start` | Production build and serve. |
| `npm run typecheck` | TypeScript check. |
| `npm test` | Node test runner with a fresh in-memory PGlite per suite. |
| `npm run smoke` | HTTP smoke suite against a running, seeded server. |
| `npm run db:generate` | Generate SQL with drizzle-kit and inline it into the bundle. |
| `npm run db:migrate` | Apply pending migrations. |
| `npm run db:seed` | Idempotent seed. |
| `npm run db:reset` | Drop everything, migrate and reseed. |
| `npm run storage:setup` | Verify storage credentials and create the private bucket. |

---

## What is implemented

- **Foundations:** marketing site, client shell, staff back office, legal/CMS pages,
  auth, double-entry ledger, migrations, seed, tests and smoke suite.
- **KYC & funding:** multi-step KYC with document uploads, deposit intents with proof,
  withdrawal requests with verification codes, internal transfers and admin queues.
- **Trading & investments:** 134-instrument market catalog, demo account and trades,
  copy trading, bots/signals, investment plans, payouts and portfolio views.
- **Credit & growth:** loan applications, underwriting, disbursement, repayments,
  referrals with tiers and ledger-backed commissions.
- **Hardening:** client/staff TOTP, password reset and legacy email-verification tokens, session
  rotation and idle timeout, staff RBAC, step-up authentication, dual control,
  impersonation, IP allowlist, CSV exports, i18n (bottom-left picker with all ISO 639-1
  and ISO 639-3 languages; the whole interface auto-translates to the selected
  language, with offline catalogues for 10 unsupported languages, device-language
  detection on first visit and local Intl formatting), structured logs, metrics and
  health checks.

See `docs/TESTING.md` for acceptance journeys and `SITE_SPECIFICATION.md` for the full
product specification.

---

## Architecture

```
src/
  app/                 routes: marketing, (auth), (app), /admin, /api
  components/          design system, client shell, admin UI
  db/
    schema.ts          Drizzle schema (users, ledger, sessions, audit, settings…)
    client.ts          pool vs PGlite, lazy singleton, transactions
    migrate.ts         forward-only runner with advisory lock
    migrations.generated.ts   SQL inlined at build time
  lib/
    ledger.ts          double-entry primitives, balances, idempotent posting
    providers/         mock adapters behind vendor-neutral interfaces
    auth/              sessions, cookies, password hashing
    hardening.ts       step-up, dual control, impersonation, IP allowlist
    observability.ts   counters, histograms, error ring buffer, alerts
    i18n.ts            locale codes, EN/ET labels and locale-aware Intl formatting
    offline-catalogues.ts  curated translations for 10 unsupported languages
    languages.ts       combined ISO 639-1 + ISO 639-3 picker registry
    language-codes-6393.ts  generated ISO 639-3 catalogue (7,863 languages)
    translate.ts       translation batching/parsing helpers
    client-translate.ts  DOM translation engine with browser cache
    translation-bootstrap.tsx  device-language detection and locale application
  proxy.ts             request ids, route guards and baseline security headers
  instrumentation.ts   process-level error tracking
drizzle/               generated SQL migrations
scripts/               seed, reset, migrate, smoke
tests/                 Node test suites
docs/                  architecture, operations, security and testing guides
```

### Money rules

- Amounts are integer cents; no floating point.
- Every transaction has balanced debits and credits, enforced in `postTransaction`.
- Postings are idempotent by key, so retries cannot double-charge.
- Approvals and ledger writes share one database transaction with row locks.
- Balances are summed from entries, never stored as a mutable field.
- Corrections are compensating entries; history is immutable.

### Auth and security

- Separate cookies for clients (`fm_user`) and staff (`fm_admin`).
- Random 256-bit session tokens; only SHA-256 hashes are stored.
- Cookies are browser-session cookies (no `expires`/persistent `maxAge`).
- Client sessions last 7 days absolute; staff sessions 12 hours with 30-minute idle timeout.
- Seven staff roles with a server-enforced permission matrix.
- TOTP for staff and clients; optional mandatory staff TOTP.
- Sensitive actions support step-up; financial actions support maker/checker approval.

### Observability

`GET /api/health` reports database, ledger balance, migration, settings and storage
checks plus metrics and recent errors. `GET /api/health?probe=live` is a cheap liveness
probe. Every response includes `x-request-id`; logs are newline-delimited JSON.

---

## CI

`.github/workflows/ci.yml` runs typecheck, unit/integration tests, a production build and
the HTTP smoke suite against a freshly seeded PGlite database on every push and PR.

---

## Documentation

- `docs/ARCHITECTURE.md` — request layers, money model, identity and providers.
- `docs/RUNBOOK.md` — deployment, health interpretation and incident response.
- `docs/SECURITY.md` — demo boundary, authentication, authorisation and auditability.
- `docs/TESTING.md` — commands, coverage areas and manual acceptance journeys.

See `SITE_SPECIFICATION.md` for screens, data model and roadmap.
