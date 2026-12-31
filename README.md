# Sentinel

Find a failed request, inspect its spans and logs, and track the incident in one dashboard. Sentinel collects application telemetry through HTTP and stores it in local SQLite or a remote Turso database.

[Project site](https://sentinel-supernova.onrender.com/) · [Architecture and limits](docs/ARCHITECTURE.md) · [Design standard](docs/EUREKA-DESIGN-STANDARD.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

**Pre-release · single operator.** Use a private test workspace with non-sensitive data. The dashboard, embeds and management API share an operator credential. Anyone with it can manage the workspace and read project keys. Team roles in the UI do not provide separate authenticated accounts or tenant isolation.

![Sentinel Logs Explorer filtered to synthetic storefront API requests, including a slow request and an HTTP 500.](docs/screenshots/storefront-logs.png)

Actual local development workspace with synthetic requests; no live or customer data.

## Run locally

Start from a fresh checkout using the version in [`.node-version`](.node-version). The [official Node.js 24.24.0 distribution](https://nodejs.org/en/download/archive/v24.24.0) bundles npm 11.21.3; the [lockfile](package-lock.json) pins the application dependencies, including Next.js 16.5.1 and React 19.3.1. Select this toolchain in your current terminal (for example, using your existing version manager). Do not change another project's toolchain or install a global npm version just for Sentinel.

**Bash (Linux, macOS or WSL)**

```bash
git clone https://github.com/sammy-cool/sentinel.git
cd sentinel
type -a node npm
node -p "process.execPath"
node --version
npm --version
```

**PowerShell 7.2+ (Windows)**

```powershell
git clone https://github.com/sammy-cool/sentinel.git
Set-Location sentinel
Get-Command node,npm.cmd -All | Select-Object Name,Source
node -p "process.execPath"
node --version
npm.cmd --version
```

Check for Node `v24.24.0` and npm `11.21.3` before installing. If your shell resolves an older executable or an npm from another installation, activate the correct toolchain in this terminal and repeat the checks. A version manager's selected version alone does not establish which executable runs. On Windows, `npm.cmd` uses the bundled command directly without requiring you to loosen PowerShell's script execution policy.

**Bash**

```bash
npm ci
cp .env.example .env.local
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

**PowerShell**

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Save the resulting value as `SENTINEL_OPERATOR_PASSWORD` in the new `.env.local` file. Keep it private, use a unique random password of at least 32 characters per instance, and never commit the file. Leave the local URL values unchanged and do not add remote database or webhook credentials to this disposable test workspace.

Before starting the server, inspect the local database configuration and initialize the fresh database explicitly. These commands work in both shells and load the new `.env.local` file:

```text
node --env-file=.env.local scripts/database.mjs inspect
node --env-file=.env.local scripts/database.mjs migrate --apply
node --env-file=.env.local scripts/database.mjs inspect
```

A missing database should report `fileExists: false` and `versionMatches: false` initially; inspection creates nothing. The second command authorizes schema writes to the configured database. Continue only when it succeeds and the final inspection reports `versionMatches: true`. For an existing database, stop here and follow the [upgrade and operating notes](docs/ARCHITECTURE.md) first. The version check is not a full readiness test.

**Bash**

```bash
npm run dev -- --hostname 127.0.0.1
```

**PowerShell**

```powershell
npm.cmd run dev -- --hostname 127.0.0.1
```

After Next.js starts, confirm [the local readiness endpoint](http://127.0.0.1:3000/api/v1/health) returns HTTP 200. Open [the dashboard](http://127.0.0.1:3000/dashboard). Sign in as `operator` at the browser’s HTTP Basic prompt. If you see HTTP 503 on the dashboard, check the password length and restart Next.js after updating the environment. Create a project in **Projects** and copy its ingestion key. Only use HTTP on loopback. Require HTTPS before allowing remote access.

## Send your first log

In another terminal, paste the **project ingestion key** when prompted. The operator password is only for management.

**Bash**

```bash
read -rs -p 'Project ingestion key: ' SENTINEL_INGESTION_KEY
echo
curl --fail-with-body -sS http://127.0.0.1:3000/api/v1/ingest/batch \
  -H "Authorization: Bearer ${SENTINEL_INGESTION_KEY}" \
  -H 'Content-Type: application/json' \
  --data '{"logs":[{"level":"INFO","service":"local-check","message":"First log from the quickstart"}]}'
unset SENTINEL_INGESTION_KEY
```

**PowerShell**

```powershell
$env:SENTINEL_INGESTION_KEY = Read-Host 'Project ingestion key' -MaskInput
try {
    $body = @{ logs = @(@{
        level = 'INFO'
        service = 'local-check'
        message = 'First log from the quickstart'
    }) } | ConvertTo-Json -Depth 4
    Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3000/api/v1/ingest/batch' `
        -Headers @{ Authorization = "Bearer $env:SENTINEL_INGESTION_KEY" } `
        -ContentType 'application/json' -Body $body -ErrorAction Stop |
        ConvertTo-Json -Depth 4
} finally {
    Remove-Item Env:SENTINEL_INGESTION_KEY
}
```

Check for `ingested: 1` and the expected project ID in the response. In **Logs**, select your test project and look for the service `local-check`. No sample measurement appears until data is accepted.

Next, follow the [synthetic local storefront walkthrough](examples/real-world-store/README.md) to generate actual HTTP logs, request traces and a controlled error using the bundled Node SDK, without a production account or payment data.

For application integration, see the [Node SDK source](packages/node-sdk/index.js) and configure the [browser script](public/sdk/sentinel.js) with the generated project ID, ingestion key and Sentinel URL. Copy the snippet from **Integrations**. For cross-origin ingestion, allow the application origin in `CORS_ALLOWED_ORIGINS`. Any key shipped in browser code is visible to visitors. Use server-side collection for private keys.

### Server and Collector integrations

The [Node SDK](packages/node-sdk) is a pre-release CommonJS library distributed from this repository, not a public npm registry package. From your Node.js application, install it using the path to your Sentinel checkout (for example, `npm install ../sentinel/packages/node-sdk`, or `npm.cmd install ../sentinel/packages/node-sdk` in PowerShell). Use `node -p "require.resolve('@sentinel-observability/node')"` in the application to verify it resolves the local installation. Set `SENTINEL_INGESTION_KEY` in the server environment before copying the Node.js snippet from **Integrations**. Use server-side secrets, not a public environment variable or committed source.

In **Integrations**, select **OpenTelemetry OTLP** to generate a Collector configuration for traces and logs. Export the project ingestion key as `SENTINEL_INGESTION_KEY` in the Collector process environment. The example listens for local OTLP/HTTP traffic on `127.0.0.1:4318` and uses the [OTLP HTTP exporter](https://github.com/open-telemetry/opentelemetry-collector/tree/main/exporter/otlphttpexporter) with `encoding: json` and `compression: none` when sending to Sentinel. The handlers accept selected OTLP JSON fields with a 1 MiB request-body cap and a 250-record cap. The generated config uses [exporter queue batching](https://github.com/open-telemetry/opentelemetry-collector/tree/main/exporter/exporterhelper#sending-queue-batch-settings) to split by item count; large individual records or their serialized JSON may still exceed the byte cap. Test the exporter against a private project. Protobuf ingestion and OTLP metrics persistence are not supported. For a remote Collector deployment, configure the receiver's binding and network access for that environment.

#### Optional first-run Collector smoke

After a production build, run the opt-in smoke from a clean checkout without any `.env` files. Download and verify the platform-appropriate **OTLP-only Collector 0.167.0** executable from its [official release](https://github.com/open-telemetry/opentelemetry-collector-releases/releases/tag/v0.167.0) using the published SHA-256 for that asset. Install no new npm dependencies. Keep local port 4318 free for the receiver.

```bash
npm run build
SENTINEL_COLLECTOR_BIN=/absolute/path/to/otelcol-otlp node --import tsx scripts/verify-collector.cjs
```

The smoke starts the built Sentinel on loopback, generates random test-only credentials in a disposable SQLite workspace, selects a test project and copies the actual rendered Integrations snippet through a test clipboard. It runs the Collector's configuration validator, submits a synthetic linked log and trace, then 251 records of each signal to exercise batch splitting, checks the outgoing HTTP payload type and Sentinel acceptance results, and confirms persisted project-scoped rows via the authenticated stream and SQLite. It stops test processes and removes the disposable data on completion. It neither contacts a production instance nor publishes data, and is intentionally separate from `npm test` because it requires a verified external binary.

## Deployment

### Render

1. Create a dedicated Turso database and a token for this environment. Keep credentials out of the repository.
2. Use the [Blueprint](render.yaml). Set `SENTINEL_OPERATOR_PASSWORD`, `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. **Existing service owners must add these in the Render dashboard before deploying.** Render skips [`sync: false` values on updates](https://render.com/docs/blueprint-spec#setting-environment-variables).
3. Set both `NEXT_PUBLIC_APP_URL` and `SENTINEL_DASHBOARD_URL` to your HTTPS origin before building. Configure `CORS_ALLOWED_ORIGINS` for browser clients using exact origins separated by commas. Leave private probes and demo seeding disabled.
4. Before any deployment, verify the actual target database, stop competing writers (Render deployments may overlap old/new processes), take and rehearse a restorable backup on a disposable staging copy. From an authorized checkout or runner with Node 24.24.0 and the target's `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` privately configured, run `npm run db:inspect`, then only after owner approval `npm run db:migrate -- --apply`, then inspect again. The version marker is not proof of target identity or backups. Render Free does not provide a pre-deploy command or shell; do not put migration into build, start or readiness to work around this.
5. Check the linked branch and Auto-Deploy settings before pushing. Only after backup/staging and migration clearance, deploy manually; verify the running revision, [Node runtime](https://render.com/docs/node-version), build logs, readiness and unauthenticated dashboard denial. Use only an authorized disposable test project to exercise ingestion. Keep Render readiness enabled.

[Render Free](https://render.com/docs/free) can spin down and lose local files. Use persistent remote storage. In-process checks pause while the instance sleeps. Choose an always-on host and independent uptime checks if you rely on alert delivery.

### Docker Compose

Use Docker Compose v2 and a local `.env.local` from the quickstart. The image builds Next.js with webpack under Node 24 and runs as the unprivileged `node` user. Compose passes the public app URL at build time and the operator credential at runtime. Rebuild after changing the public URL. Run either stack from the repo root.

```bash
# Fresh local app on http://127.0.0.1:3000
docker compose --env-file .env.local build sentinel
docker compose --env-file .env.local run --rm --no-deps sentinel node scripts/database.mjs inspect
docker compose --env-file .env.local run --rm --no-deps sentinel node scripts/database.mjs migrate --apply
docker compose --env-file .env.local up -d

# Alternative fresh local gateway on http://localhost:8080
# Set both URL variables to http://localhost:8080 in .env.local first.
docker compose --env-file .env.local -f deploy/docker-compose.yml build app
docker compose --env-file .env.local -f deploy/docker-compose.yml run --rm --no-deps app node scripts/database.mjs inspect
docker compose --env-file .env.local -f deploy/docker-compose.yml run --rm --no-deps app node scripts/database.mjs migrate --apply
docker compose --env-file .env.local -f deploy/docker-compose.yml up -d
```

For existing installations, stop the old app and other writers first, verify the backed-up database and rehearse the explicit migration on a disposable copy before running these commands. Both stacks publish only on loopback and use **separate named volumes**. The gateway serves HTTP and local SQLite. The root stack can also use Turso. Terminate TLS at a trusted proxy before exposing either stack. Preserve the external Host header, including a nonstandard port, so same-origin console requests pass validation. Check the [operating notes](docs/ARCHITECTURE.md) before migrating existing data.

**Upgrading the root Compose stack** — the previous bind mount was `./data`. Stop writes and back up the entire directory before changing versions. To reuse a reviewed, private database, set `SENTINEL_DATA_VOLUME=./data` and ensure the container user (UID 1000) can write it. Otherwise the new named volume starts empty. Never reuse the database bundled in older source archives for production. Rotate credentials ever committed to Git and verify any secondary ingestion keys are revoked.

## Verification

Run `npm run check:all` in an isolated checkout. It checks formatting, TypeScript, lint, a production build and the test suites. The HTTP suite starts its own local server. Run `npm run test:coverage` separately to run the suites under c8 and generate `coverage/lcov.info`. See [the review checklist](CONTRIBUTING.md) for release checks and reporting limits.
