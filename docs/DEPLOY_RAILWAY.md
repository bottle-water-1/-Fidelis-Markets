# Deploying Fidelis Markets on Railway

This is the chosen hosting path for the demo/review build:

- one Railway service running `next start` on Node 22
- the existing Supabase PostgreSQL database through `DATABASE_URL`
- a Railway volume mounted at `/app/data` for KYC and deposit documents
- a free `*.up.railway.app` HTTPS domain

The application stays in `PROVIDER_MODE=mock` / `DEMO_MODE=true`. Live mode still
fails closed until real payment, KYC, market-data, execution, wallet and
notification adapters plus legal/compliance review exist.

## Why these settings

| Setting | Value | Reason |
| --- | --- | --- |
| `PROVIDER_MODE` | `mock` | Demo providers only; live mode throws by design. |
| `DEMO_MODE` | `true` | Required with mock providers; keeps demo tokens/codes working. |
| `DATABASE_URL` | Supabase pooler URL | Persistent PostgreSQL 17; local PGlite is dev-only. |
| `PGSSL` | `true` | Required for the hosted database. |
| `PG_POOL_MAX` | `5` | Keeps the pool within the Supabase pooler limits. |
| `AUTO_MIGRATE` | `true` | Single Railway replica: migrations run on first connect with an advisory lock. |
| `DEMO_UPLOAD_DIR` | `/app/data/demo-uploads` | Puts uploads on the persistent volume. Optional when the volume is mounted at `/app/data`, because the default is `<cwd>/data/demo-uploads`. |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_STORAGE_BUCKET` | existing values | Not used while demo mode writes locally, but kept for the future live storage adapter. Never expose the service key to the browser. |
| `NODE_ENV` | `production` | Railpack sets this automatically; do not override it. |

Do **not** set `PGLITE_DIR` on Railway and do **not** upload `.env.local`. Both
would point the service at an ephemeral local database. `.railwayignore` and
`.gitignore` already exclude `.env*` and `data`.

The hosted database already contains the seeded demo data (26 users, 1
super-admin). It is on migrations `0000`–`0005`; `AUTO_MIGRATE=true` applies
`0006_user_controls` and `0007_next_red_skull` on the first connection.

## Deploy with the Railway CLI

Run these from the repository root. The first command opens a browser to sign in
or create a Railway account; complete it there.

```powershell
npx.cmd @railway/cli@latest login
npx.cmd @railway/cli@latest init --name fidelis-markets
```

Set the production variables from the existing local `.env` without printing the
secret values. This PowerShell loop reads each `KEY=value` line and sends the
value over stdin. It skips local-only keys and does not echo values.

```powershell
$skip = @('PGLITE_DIR','DATABASE_URL')
$vars = [ordered]@{}
Get-Content .env | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith('#') -or -not $line.Contains('=')) { return }
  $key, $value = $line.Split('=', 2)
  $key = $key.Trim()
  $value = $value.Trim().Trim('"').Trim("'")
  if ($skip -contains $key) { return }
  $vars[$key] = $value
}
$vars['DATABASE_URL'] = (Get-Content .env | Where-Object { $_ -match '^DATABASE_URL=' } |
  Select-Object -First 1).Split('=', 2)[1].Trim().Trim('"')
$vars['PGSSL'] = 'true'
$vars['PG_POOL_MAX'] = '5'
$vars['AUTO_MIGRATE'] = 'true'
$vars['DEMO_UPLOAD_DIR'] = '/app/data/demo-uploads'
$vars['PROVIDER_MODE'] = 'mock'
$vars['DEMO_MODE'] = 'true'

foreach ($entry in $vars.GetEnumerator()) {
  $entry.Value | npx.cmd @railway/cli@latest variable set $entry.Key --stdin --skip-deploys
}
```

Add the persistent volume and deploy:

```powershell
npx.cmd @railway/cli@latest volume add --mount-path /app/data
npx.cmd @railway/cli@latest up --ci
npx.cmd @railway/cli@latest domain
```

In the Railway service settings, set:

- **Healthcheck path**: `/api/health`
- **Healthcheck timeout**: `300` seconds
- **Replicas**: `1` while `AUTO_MIGRATE=true`

Railway's Config-as-Code (`railway.json` / `railway.toml`) is deprecated and new
services cannot opt into it, so these three values live in the service settings.

## Deploy from the dashboard instead

1. Create a project and an empty service.
2. Connect the repository you normally deploy from, or run
   `npx @railway/cli up` from this directory if the repository has no remote yet.
3. Add the variables from the table above under **Variables**.
4. Add a volume with mount path `/app/data`.
5. Set the healthcheck and replica settings listed above.
6. Deploy, then run `railway domain` (or **Settings → Networking → Generate
   Domain**) and open the HTTPS URL.

## Verification after deploy

```powershell
$url = 'https://<service>.up.railway.app'
Invoke-RestMethod "$url/api/health" | ConvertTo-Json -Depth 6
```

Expect `status: healthy`, `demoMode: true`, and `database`, `ledger`,
`migrations`, `settings` and `storage` all `ok`. Then:

1. Sign in as `godswill@fidelismarkets.demo` / `Password123!`.
2. Open `/admin/login` and sign in as `admin@fidelismarkets.demo` /
   `Admin123!Demo`.
3. Upload a small PNG/PDF as a KYC document, approve it in `/admin/kyc`, and
   confirm the inline preview works.
4. Redeploy or restart the service and confirm the same document still opens.
   That proves the volume is mounted correctly. Without the volume the document
   preview returns 404 after a redeploy.
5. Confirm there is no hosted demo/simulated warning banner; the review build
   keeps the neutral UI copy.

The full `npm run smoke` suite is intended for a freshly seeded database and
creates rows. If you run it against the hosted demo, clean up afterwards and do
not run `db:reset` on the hosted database without explicit approval.

## Operations

- **Migrations**: leave `AUTO_MIGRATE=true` on a single replica. If the service
  is ever scaled past one replica, set it to `false` and run
  `npm run db:migrate` as a one-off command before the deploy.
- **Uploads**: stored on the Railway volume at `/app/data/demo-uploads`. Back up
  the volume (Railway volume backups) and keep the Supabase database backups
  enabled.
- **Logs**: Railway captures the structured JSON line logs. Filter on
  `requestId` when investigating an incident.
- **Health**: `/api/health?probe=live` is the cheap liveness probe;
  `/api/health` is the dependency probe.
- **Secrets**: rotate `SUPABASE_SERVICE_ROLE_KEY`, the database password and the
  seed passwords if they were ever exposed.
- **Cost control**: Railway is not free; the volume and service accrue usage.
  A free `*.up.railway.app` URL is the domain, not free hosting.
- **Live mode**: not part of this deployment. `PROVIDER_MODE=live` fails closed
  and requires real adapters, licensing, KYC/AML, custody, legal review and
  audits.

## Troubleshooting

- **Login redirects back to `/login`**: the URL must be HTTPS. Production
  cookies are `Secure`.
- **Health reports `unhealthy` / pending migrations**: inspect Railway logs for
  `Migration failed`; confirm `DATABASE_URL` and `PGSSL=true`.
- **Health reports storage `ok` but documents vanish after redeploy**: the volume
  is missing or mounted at the wrong path. Confirm `/app/data` and
  `DEMO_UPLOAD_DIR=/app/data/demo-uploads`.
- **Build uses the wrong Node version**: `.nvmrc` pins Node 22; check the build
  log for the detected version.
- **The service runs on PGlite**: `DATABASE_URL` is empty or `.env.local` was
  uploaded. Remove `.env.local` from the deployment and set the variable.
