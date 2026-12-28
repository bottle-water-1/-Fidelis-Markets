<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Fidelis Markets — project handoff (read this first)

This file is the project handoff for OpenCode/agents. Read it before making changes so work continues safely without breaking existing behavior.

## What this project is
- Fidelis Markets: a full-stack **demo** trading and investment platform.
- Includes public marketing site, client portal, and staff/admin back office.
- Runs on simulated money. No real funds are held/moved.
- Money movements are modeled as balanced double-entry ledger transactions (integer cents, idempotency keys).

## Stack / runtime
- Next.js 16.4.6 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion.
- DB: PGlite (local default, stored in `data/pglite`) or Postgres via `DATABASE_URL`.
- ORM/migrations: Drizzle (`drizzle/`, `drizzle.config.ts`, `src/db/migrations.generated.ts`).
- Tests: `tsx --test tests/*.test.ts`.

## Quick setup (Windows / new laptop)
1. Install Node.js 22+ and npm.
2. In this folder run:
   - `npm install`
   - copy `.env.example` to `.env` (and set values as needed)
   - `npm run db:migrate` (or `npm run db:reset` for fresh local demo DB + seed)
   - `npm run dev` (http://localhost:3000)
3. Or double-click `Open-OpenCode-Project.cmd` in this folder. It checks for OpenCode, installs it if missing (needs npm or the OpenCode installer), then launches OpenCode in this project.

## Useful commands
- `npm run dev` — dev server
- `npm run build` / `npm start` — production
- `npm run typecheck` — TypeScript check
- `npm test` — test suite
- `npm run db:generate` — generate Drizzle SQL + inline migrations
- `npm run db:migrate` — apply migrations
- `npm run db:seed` — idempotent seed
- `npm run db:reset` — reset local DB + seed
- `npm run smoke` — HTTP smoke suite against a running seeded server

## Seeded local/demo accounts
- Client: `godswill@fidelismarkets.demo` / `Password123!` (`/login`)
- Staff (super admin): `admin@fidelismarkets.demo` / `Admin123!Demo` (`/admin/login`)

## Environment notes
- See `.env.example` for full list. Never commit real secrets.
- Default local mode: `PROVIDER_MODE=mock`, `DEMO_MODE=true`, no `DATABASE_URL` required (uses PGlite).
- Live mode is fail-closed (`PROVIDER_MODE=live`, `DEMO_MODE=false`, real `DATABASE_URL`) and requires real adapters; demo token/code responses are suppressed.
- `AUTO_MIGRATE=false` by default; prefer `npm run db:migrate` on deploy (or `true` for single-instance host).
- Email: Resend preferred (`RESEND_API_KEY`, `MAIL_FROM`), SMTP fallback supported. Referral/reset links use `NEXT_PUBLIC_SITE_URL` / `SITE_URL`.
- Storage: `config.documentStorage` selects document sink independent of `PROVIDER_MODE`: `"local"` (`DEMO_UPLOAD_DIR`, default `data/demo-uploads`) for local mock mode, `"supabase"` (private `fidelis-documents` bucket) for live mode, `DOCUMENT_STORAGE=supabase`, or `auto` on Vercel (`VERCEL=1`) / Netlify (`NETLIFY=true`). Hosted mock mode must have `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set (serverless local disk is read-only).

## Current product/behavior rules (do not break)
- **User handles Vercel/deployment**. Do not deploy.
- **No destructive actions / no smoke tests against shared hosted DB**. Local PGlite is safe for local testing.
- Withdrawal rails for NEW requests: `usdt_trc20`, `usdt_erc20`, `bitcoin`, `ethereum` only. Bank transfer is not offered for new requests. Legacy `bank_transfer`/old rows remain readable.
- Client can cancel withdrawal while `awaiting_code`/`pending` (refunds hold, status `cancelled`, reason recorded). Admin/staff can cancel `awaiting_code`/`pending` (permission-gated, refunds hold, records reviewer/reason/time).
- Loan flow: **admin approval does NOT credit funds**. Approved means accepted. Funds are credited only when admin disburses (`loan_disbursement` posted, status becomes `disbursed`).
- Bot/copy earnings are settled when a user loads `/dashboard`, `/trade/bots`, or `/trade/copy` (idempotent per UTC day; no cron). Bot posts daily `bot_profit` and returns principal on maturity (`bot_principal_release`). Copy posts daily `copy_profit`; "Stop copying" returns locked allocation (`copy_principal_release`) and marks subscription stopped.
- Landing page: keep original landing copy/layout intent stable; do not reintroduce hype/fake testimonials/unverifiable stats. The hero right side is a **live Market board** (real reference prices polled from `/api/markets`, green/red flash, sparkline). Animations must respect `prefers-reduced-motion` and stay subtle (<0.6s, no glow/floating blobs/looping decorative animations).
- Keep labels/behavior consistent where already established (e.g. `Credit/Debit`, `Login as ...`, `Delete ...`). Referral links must be host-aware.

## Recent completed work (latest commits)
- `6e786db` Fix bot/copy payouts, withdrawal rails, and landing market board
  - Added `src/lib/earnings.ts` to credit daily bot/copy earnings idempotently and release matured bot principal.
  - Added copy stop flow: `src/app/api/copy/stop/route.ts` + `src/components/app/copy-stop-button.tsx`; copy page shows stop/return messaging.
  - Added admin loan disbursement action: `src/app/admin/(portal)/loans/loan-disburse-action.tsx` + wired in admin loans page; client loan history clarifies approved vs disbursed.
  - Withdrawal rails/cancel flow updated (new crypto rails only; client/admin cancel before code verification). Migrations: `drizzle/0008_bent_plazm.sql`, `drizzle/0009_nasty_ken_ellis.sql`.
  - Home page hero now shows live Market board (`src/components/marketing/market-board.tsx`); public marketing pages do not show the board.
  - Marketing/UI cleanup: removed hype/fake stats/testimonials patterns, removed gradient/glow treatment, replaced fonts (Source Sans 3 / Source Serif 4), logo/icon updates.
- `98a29e5` Fix email flows, admin CMS/instruments, and dashboard UX
- `84bc43c` Fix admin/user flows, referral links, and email fallback
- `82ba81c` Prepare site for deployment

## Key files (quick map)
- Landing: `src/app/page.tsx`
- Market board (home hero): `src/components/marketing/market-board.tsx`
- Market quotes API: `src/app/api/markets/route.ts`, logic in `src/lib/market.ts`
- Bot/copy earnings settlement: `src/lib/earnings.ts`
- Bots page: `src/app/(app)/trade/bots/page.tsx`
- Copy page: `src/app/(app)/trade/copy/page.tsx`
- Copy stop API/UI: `src/app/api/copy/stop/route.ts`, `src/components/app/copy-stop-button.tsx`
- Loans (admin): `src/app/admin/(portal)/loans/page.tsx`, `src/app/admin/(portal)/loans/loan-disburse-action.tsx`, `src/lib/loans.ts`
- Loans (client history): `src/app/(app)/credit/history/page.tsx`
- Withdrawals: `src/lib/withdrawals.ts`, `src/lib/withdrawal-methods.ts`, `src/app/(app)/wallet/withdraw/withdraw-client.tsx`, `src/app/admin/(portal)/withdrawals/*`, `src/app/api/admin/withdrawals/[id]/cancel/route.ts`
- DB schema/migrations: `src/db/schema.ts`, `drizzle/*.sql`, `src/db/migrations.generated.ts`
- Auth/session/security: `src/lib/auth/*`, `src/lib/security/*`
- Branding/UI shell: `src/components/ui/*`, `src/components/marketing/*`, `src/app/globals.css`, `src/app/layout.tsx`

## Pending / verify next (local, no shared DB)
- Verify bot/copy flows locally on http://localhost:3000 with seeded accounts: active subscription accrues daily `bot_profit`/`copy_profit` after UTC day boundary, matured bot principal returns to cash, and "Stop copying" returns locked allocation and stops copy subscription.
- Verify loan flow: admin-approved loan is NOT credited until admin disburses; after disburse, cash balance/history reflects `loan_disbursement` and status becomes disbursed.
- Confirm home-page market board shows multiple instruments with live ticks/green-red flash/sparklines and no regressions on mobile.
- Real email delivery in production requires Resend/SMTP env vars on Vercel + redeploy (user handles deploy).

## Safe working notes
- Prefer `apply_patch`/edit tools for small changes; keep changes consistent with existing patterns.
- Do not run destructive DB commands against hosted/shared DB.
- `data/`, `.next/`, `node_modules/`, `.env*` are local/runtime (gitignored or local state) — do not commit secrets.
- If `next dev` re-adds the top Next.js agent-rules block, keep it.