# How Sentinel handles telemetry

Sentinel runs as a Next.js application with a shared database. The [HTTP routes](../src/app) accept telemetry, the [server store](../src/lib/serverStore.ts) handles reads and writes, and the [dashboard context](../src/lib/telemetryContext.tsx) keeps the selected project and data in the browser.

```mermaid
flowchart TD
    SDK["Application or collector"] -->|"Project key"| Ingest["Ingestion routes"]
    Ingest --> Store["Server store"]
    Dashboard["Operator dashboard"] -->|"Authenticated requests"| API["Management and query routes"]
    API --> Store
    Store --> DB[("Local SQLite or Turso")]
    Alerts["Alert engine"] --> Store
    Alerts --> Hooks["Configured webhooks"]
```

## API boundaries

| Route                          | Purpose                                   | Operational constraint                                                                                                                                                                                                                                                  |
| ------------------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`           | Readiness check                           | Public status and timestamp, with extra diagnostics for the operator. Database check failures return HTTP 503. Successful checks may be cached for 15 seconds.                                                                                                          |
| `POST /api/v1/ingest/batch`    | Submit logs, errors, spans and web vitals | Use a project key. Send small batches within the 1 MiB JSON limit (the application parser bounds streamed bytes regardless of Content-Length; proxies and frameworks may buffer before it). Do not assume atomic writes or safe retries of a partially processed batch. |
| `GET /api/v1/telemetry/stream` | Read a JSON dashboard snapshot            | Polling, with some workspace-wide fields even when a project is selected.                                                                                                                                                                                               |
| `POST /api/v1/ai/triage`       | Classify a query and supplied metrics     | Local heuristics are available. Setting `TYPESAFE_API_KEY` allows sending the query and metrics to a remote provider. Treat classifications as suggestions.                                                                                                             |
| `/v1/logs`, `/v1/traces`       | Receive selected OTLP JSON fields         | Test the exporter payload against the corresponding handler. OTLP metrics persistence is unsupported. The metrics endpoint returns HTTP 501 for authorized requests.                                                                                                    |

Use a separate database per trust boundary. The shared operator credential grants workspace access. Never place it in a public environment variable, client bundle or embed URL. Rotate it by replacing the runtime secret and restarting the app. A browser may cache Basic credentials, so use a private session on shared machines. CORS controls browser access to responses. It cannot authenticate callers.

## Storage and recovery

- [Database initialization](../src/lib/db.ts) selects Turso when configured, otherwise a local `sentinel.db`. Use a private writable directory and persist the whole directory, including SQLite sidecar files. PostgreSQL and ClickHouse adapters are incomplete.
- An empty project list is expected on a clean install. Use fresh credentials per project. Rotation can retain the previous key as a secondary key. Check both during incident response.
- Keep a backup outside the instance. For a cold local backup, stop writers before copying the directory. Restore into a separate instance, check database integrity and verify recent records before cutover. For Turso, use the provider's backup and restore workflow. Test the recovery procedure before relying on it.
- Use `GET /api/v1/alerts/evaluate` for a read-only preview. POST also runs probes and may dispatch notifications. Each project and window shares a snapshot during evaluation. Root spans determine nearest-rank p95 and p99 latency and the percentage with error status. Error counts represent open groups seen within the window. No sample or an unsupported signal yields a null measurement and no trigger. Review legacy heap and HTTP 5xx rules before relying on them. Root span error status alone cannot identify HTTP 5xx.
- The [alert engine](../src/lib/alertEngine.ts) uses process timers for evaluation, probes and pruning. Fleet reads hide stale external nodes without deleting them and group same-named nodes only within each project. Stale-node cleanup runs during scheduled maintenance. Timers stop during downtime. Rate-limit counters and alert cooldowns live in process memory. A restart clears them, and multiple instances can evaluate the same rules. Start with a single replica. Scaling out requires coordinated scheduling and shared limits.

## Operating checks

1. Before an upgrade, capture the running revision and configuration names, take a restorable backup and test on a copy. Do not put production credentials in the test environment.
2. After deploying, verify readiness, authentication and ingestion with a dedicated test project. Check the event appears in the intended project after a restart. Verify outbound integrations only against destinations you control. Alert webhooks and synthetic probes reject redirects and set request deadlines. In the default public-only mode the socket consumes the same checked DNS addresses, while preserving the original hostname for TLS and HTTP; the explicit private-network opt-in allows private services and must remain off on public deployments. Configure the final destination URL directly.
3. Monitor response errors, latency, memory, database size, retention and alert delivery independently. If checks fail, stop new writes, preserve the affected data and compare schema changes before rolling back application code.
4. The optional [Nginx gateway](../deploy/nginx/nginx.conf) limits ingestion per connecting address. A reverse proxy can group clients under one address. Configure trusted proxy handling and rate limits at the outer edge for your network. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/) describes the host binding model.

## Render health checks

See the [Render availability and release runbook](RENDER-OPERATIONS.md) for provider suspension, workspace usage limits and incident recovery.

Keep the health check at `/api/v1/health`. In production, set `SENTINEL_OPERATOR_PASSWORD` to a random value with at least 32 characters after trimming. For Turso, set `TURSO_DATABASE_URL` and a write-capable `TURSO_AUTH_TOKEN` for that database. For SQLite, mount persistent storage at `DATA_DIR`.

Public GET and HEAD share one database read after schema initialization. A check that waits four seconds returns 503 while the underlying initialization continues. Look for `[readiness]` in the new instance's logs. A single timeout during startup may clear on the next check. If failures continue, verify the environment, database access and migration permissions. Keep credentials out of logs and support tickets.

Confirm the new commit is live in Render before testing. Expect 200 from the public health endpoint and 401 from an unauthenticated request to `/dashboard`.

Operator-only health diagnostics show the active heartbeat target and interval when running. A `lastStatusCode` of `0` records a failed network request; `null` means no heartbeat attempt has completed yet.

### Scoped telemetry identity migration

Span identity is now `(project_id, trace_id, id)`; server node identity is `(project_id, id)`. External IDs and existing row IDs remain unchanged, including existing orphan records. The startup migration rebuilds only these two tables inside a write transaction, preserving stored rows, indexes and the project cascade trigger using SQLite’s create-copy-drop-rename procedure. Legacy databases with custom views, external triggers, or foreign keys involving either target table are conservatively blocked before rebuilding; review these dependencies with the database owner, rather than disabling or dropping them automatically. New span and node inserts referencing a missing project are rejected by database triggers, including an ingestion request that was authenticated just before project deletion.

Before upgrading an existing installation, stop other writers and create and verify a complete provider-managed or SQLite backup. Ensure the database has enough space and execution time to copy both tables; large remote databases should be migrated during a controlled maintenance window. The migration is idempotent and rolls back both table rebuilds on error. A legacy record with a NULL external ID cannot be safely assigned an identity automatically and will block migration; inspect and resolve it from backup evidence rather than deleting it blindly. Any historic cross-project collisions already discarded cannot be recovered from the new schema. Existing orphan records are retained rather than silently removed.

The old binary uses `ON CONFLICT(id)`, which is incompatible with the composite keys. Do not run mixed old/new app versions against the upgraded database. To roll back, restore the verified pre-upgrade backup with the old binary; that restore discards writes made after the snapshot, so preserve a copy of the upgraded database and reconcile later telemetry before rollback if needed. No production database migration or remote Turso recovery has been executed as part of local verification.

### Ingestion bounds and data integrity

Native batch and span-array ingestion, and nested OTLP log/trace requests, accept at most 250 logical records per request as well as the existing 1 MiB request-body limit. Oversized record counts receive HTTP 413; malformed structure or fields receive HTTP 400 before the first record is stored. The pinned OTLP-only Collector uses exporter sending-queue batching with a 250-record maximum (both traces and logs); large individual records may still exceed the byte limit. The browser SDK's fixed eight-record flush threshold is unchanged. The rate limiter still counts requests, not records, and runs per process.

Project keys bind each incoming record to its authenticated project. New additive insert guards stop orphan writes to logs, errors, vitals, and metrics, complementing the existing span/node guards. No historical rows are removed. Error aggregation now updates an existing deterministic row or inserts a new row in one database write batch, preventing concurrent requests from independently creating duplicate aggregates. Previously duplicated rows remain untouched; this change does not reconstruct missing history.

Bulk requests are **not all-or-nothing transactions**: each record (and any companion generated log) is persisted separately. Validation occurs before writes, but a database failure, concurrent deletion, or network interruption after processing begins may leave preceding records committed. A response with `partialWritePossible: true` means some writes may have succeeded; check project data before blindly resending because logs and errors are not idempotent. Limits and guards are additive and do not require a table rebuild. Back up and verify the database before release; do not delete existing orphan records without owner-approved reconciliation. The new guards can remain if the app binary is rolled back, provided older versions write valid project IDs; removing them requires a separately reviewed schema change. Remote Turso migration and concurrent write behavior are not yet verified in a production configuration.

Incidents, alert rules, and synthetic probes have non-null project IDs and are not workspace-wide records. An omitted rule/probe project selects the first available project as before; if no project exists, the create route now returns 409 rather than creating an orphan. Additive INSERT guards reject deleted or nonexistent projects without removing old data. Historic orphan rules/probes remain visible for operator reconciliation but are excluded from scheduler queries. The scheduler's conditional incident INSERT checks project existence and active incident uniqueness in the same SQL statement. A probe update after its row is deleted never recreates it; an already-started probe or notification cannot be recalled by deleting a project. Audit logs may have no project and intentionally survive project deletion; team records and retention policies are workspace-level and are not subject to project guards.

### Ingestion paused after authentication

A project already paused when its key is validated still receives the existing authorization rejection. If a project is paused after a request authenticates, strict HTTP ingestion checks pause status in the database write itself. A skipped write is not counted as persisted; HTTP 409 reports that ingestion was not persisted and multi-write requests flag that earlier writes may have succeeded. This includes native and OTLP bulk ingestion and companion telemetry writes. The application-level pause cache is not the sole guard against a race. This does not make multi-record operations atomic or idempotent.

### Audit provenance

The current shared Basic operator credential identifies a single shared operator, not a named human. Audit events posted from the dashboard use a server-derived actor label, no fabricated email or forwarded IP address, and an `operator:reported:` action namespace. These are operator-reported notes, not proof that a server mutation took place. Actual server-generated policy/rotation/backup audit entries identify whether the actor is the shared operator or system. Explicit audit POST reports success only after confirmed persistence; other server mutation events are best-effort, not transactionally guaranteed. Historical entries may include legacy unverified actor/address metadata. The audit table is not a tamper-evident ledger. Do not include secrets in audit notes; real individual identity, tenant authorization, and durable transactional auditing are launch blockers.
