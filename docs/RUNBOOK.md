# Operations runbook

## Local development

```bash
npm install
npm run db:reset
npm run dev
```

Default storage is embedded PGlite at `data/pglite`; no Docker or native Postgres is
required. To wipe demo state, stop the server and run `npm run db:reset`.

## Deploy

1. Provision PostgreSQL 14+ and set `DATABASE_URL`. For hosted databases set `PGSSL=true`
   unless the host is localhost.
2. Set storage credentials if document upload is needed:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`.
   Run `npm run storage:setup` once to verify/create the private bucket.
   In mock mode uploads are written to `DEMO_UPLOAD_DIR` (default
   `data/demo-uploads`), so a hosted demo needs a persistent disk mounted there.
3. Keep `DEMO_MODE=true` (or omit it; the safe default is demo). Never expose service
   role keys or database credentials to the browser.
4. Run `npm run build`, then `npm start`. Run `npm run db:migrate` as a release step.
   `AUTO_MIGRATE=true` is available for single-instance deployments but is not required.
   Do not enable it when running more than one replica; use a separate migration step.

### Railway

See [`DEPLOY_RAILWAY.md`](DEPLOY_RAILWAY.md) for the full walkthrough. Summary:
one service, volume at `/app/data` with `DEMO_UPLOAD_DIR=/app/data/demo-uploads`,
`AUTO_MIGRATE=true`, healthcheck `/api/health`, and `railway domain` for the HTTPS
hostname. Railway Config-as-Code (`railway.json`) is deprecated for new services;
use the dashboard or Infrastructure as Code instead. The free `*.up.railway.app`
URL is a domain, not free hosting.
5. Check `/api/health`. `status: healthy` means database, ledger balance, migrations and
   settings are good. `degraded` is non-fatal (for example storage is not configured).
   `unhealthy` returns HTTP 503 and requires action.

## Health and alerts

- `GET /api/health?probe=live` is a cheap liveness probe.
- `GET /api/health` returns dependency checks plus metrics and recent errors.
- The response includes `x-request-id`; every request emits a correlated access log.
- Alerts are derived in-process from the error counter and latency histograms:
  ≥10 errors or p95 >1500 ms on an instrumented operation. Wire `recordError` to your
  error tracker and `observabilitySnapshot()` to your metrics collector if needed.

## Common incidents

### `/api/health` reports ledger imbalance

Stop money-moving writes. Query `ledger_stats()` equivalent through the admin ledger page
or SQL:

```sql
select sum(case when direction = 'credit' then amount_cents else -amount_cents end)
from ledger_entries;
```

A non-zero value indicates corrupt data. Do not edit rows directly. Identify the last
balanced transaction, restore from backup if necessary and use an audited compensating
adjustment after the root cause is fixed.

### Pending migrations

If health reports pending migrations, run `npm run db:migrate` and redeploy. The runner
is forward-only and safe to retry. Do not hand-edit `schema_migrations`.

### Storage unavailable

Uploads and document review will fail. Verify `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` and bucket privacy with `npm run storage:setup`. The rest of
the platform continues to work in degraded mode.

### Elevated error rate

Inspect structured logs for `observability.error`, filter by `requestId`, and check
`/api/health` for the error ring buffer. Roll back the last deploy if the spike started
with one. Never log raw tokens, password hashes or wallet recovery phrases.

### Staff locked out of 2FA

A super admin can reset TOTP from the staff record in the database only as a break-glass
procedure. Record the change in the audit log and require the staff member to re-enroll.
Disable/enable flows require password confirmation.

## Admin controls

- Feature flags under `/admin/settings` and `/admin/settings/flags`: dual control,
  step-up, required staff TOTP, maintenance mode, IP allowlist and KYC requirements.
- Sensitive mutations return HTTP 428 with `code: "step_up_required"` when step-up is on;
  the admin UI opens a re-authentication dialog and retries.
- With dual control on, financial mutations return `pending: true` and appear in
  `/admin/approvals` for a different staff member to approve.
- Impersonation is started from a user record with a reason. The view-as banner is shown
  until the session is ended. Every start and end is audited.

## Data retention

KYC and payment proof objects live in the private bucket under `kyc/` and `deposits/`.
Deleting a user does not automatically purge stored evidence; apply the jurisdictional retention
policy with a documented job before removing objects. Audit events are append-only and
should be retained according to your compliance policy.
