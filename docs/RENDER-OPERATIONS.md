# Render availability and release runbook

The repository's [Blueprint](../render.yaml) selects a Free web service. Confirm the actual plan and configuration in the Render Dashboard; the Blueprint does not prove the live settings. Free instances are for previews rather than production availability commitments.

## Diagnose an availability incident

**Migration safety first.** Earlier revisions can cold-start database initialization from the readiness route; a failed deploy does not prove the database was unchanged. While the active/queued revision and schema are unverified, do not make production homepage or readiness requests that might wake the service. Confirm a restorable backup and staging migration, or independently verify a safe deployed revision, before opening the service to a smoke check. Use Render dashboard events and CI evidence meanwhile; leave Render's own readiness safeguard enabled.

Only after that clearance, check both public endpoints from a separate client:

```sh
curl --silent --show-error --max-time 60 --output /dev/null --write-out 'Homepage: %{http_code} (%{time_total}s)\n' https://sentinel-supernova.onrender.com/
curl --silent --show-error --max-time 60 --write-out '\nReadiness: %{http_code} (%{time_total}s)\n' https://sentinel-supernova.onrender.com/api/v1/health
```

Do not send ingestion or management requests when checking availability. Retry once after a reasonable delay if the service may be starting from idle. Compare the two responses and inspect the dashboard before taking action.

| Observation                           | Next check                                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HTTP 200 with operational readiness   | Verify the running revision in the dashboard; a green endpoint alone does not prove the latest commit is deployed.                                           |
| HTTP 503 with Sentinel JSON readiness | Inspect service logs for readiness, database connectivity and schema errors. Verify that required environment variables exist without exposing their values. |
| HTTP 503 with Render suspended page   | Check service status, recent events and workspace billing/usage. Determine why the service was suspended before changing code or redeploying.                |
| Network timeout or loading page       | Check [Render platform status](https://status.render.com/) and retry after a possible cold start. Check logs if it persists.                                 |

Never disable the readiness check to hide a database or startup failure. A release rollback is appropriate only after confirming the cause is related to the release, and it does not reverse database changes.

## Free-tier usage and reliability

Render documents 750 Free instance hours per workspace per calendar month. Free web services share this allowance, and services can be suspended when it is exhausted. Other suspension causes include billing, manual suspension and unusually high outbound traffic. See [Free instances](https://render.com/docs/free) and [HTTP 503 troubleshooting](https://render.com/docs/troubleshooting-deploys#503-service-unavailable).

The repository includes a scheduled GitHub Actions readiness check. Frequent requests can keep a Free service from sleeping and consume the shared allowance. Render's documented idle threshold is 15 minutes, so a ten-minute keepalive is not a substitute for a production availability plan. Scheduled requests are disabled by default: set the repository Actions variable `SENTINEL_ENABLE_KEEPALIVE` to `true` only if frequent monitoring is intentionally needed and the hosting allowance supports it. A manual workflow dispatch still checks readiness when scheduled checks are disabled, provided the secret or repository variable `RENDER_APP_URL` is configured; an enabled/manual check without a target fails explicitly without making a request. The server-side autonomous heartbeat is also off by default, even when Render supplies its external URL; set the runtime environment variable `SENTINEL_ENABLE_AUTONOMOUS_HEARTBEAT=true` only if intentional. Avoid enabling both loops unnecessarily. Review the workspace's included usage before enabling the schedule. Do not attempt to bypass provider usage or suspension policies.

If availability or unattended alert delivery is required, evaluate an always-on instance and an independent monitor. Agree on budget, backup/restore, database persistence, and alert expectations before upgrading. Do not assume a paid plan eliminates every failure mode.

## Before a manual release

- Confirm the linked branch and Auto-Deploy setting before pushing. A push can trigger deployment automatically.
- Record the running revision and review CI evidence for the candidate. An optional scanner step that was skipped is not a passing SonarQube quality gate.
- Test storage migrations and restore procedures using disposable data first. Confirm a restorable backup, not just a copy of an active database file.
- Render Free does not offer a pre-deploy command, one-off shell jobs or dashboard/SSH shell. Run the explicit database lifecycle from an authorized checkout/runner using the intended database credentials. Inspect with `npm run db:inspect`; after owner-approved backup, staging and quiescence, run `npm run db:migrate -- --apply` and inspect again. Build, start and readiness do not migrate; a missing/incompatible schema reports not ready. The marker alone does not establish target identity. Restart the app after an approved schema repair; existing connections may retain stale schema metadata.
- A zero-downtime deploy may briefly overlap old and new instances. Manually deploying does not prove old writers are stopped. Quiesce competing writers or plan a staged copy/cutover before schema changes; do not run a pre-composite-key binary against the upgraded database.
- Review Render events and logs after deployment. Verify the running revision, both public endpoints and the authenticated dashboard. Run synthetic ingestion only in a dedicated authorized test project.
- Keep the previous application revision and data recovery procedure available. Do not overwrite a database with an old backup without evaluating intervening writes.

Record the incident's UTC timestamp, request status, deployed revision if known, observed provider status, confirmed cause, manual actions and verification of recovery. Do not include access tokens, ingestion keys or private customer telemetry.
