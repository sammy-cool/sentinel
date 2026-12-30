# Sentinel engineering standards

## Before changing code

- Use the genuine TypeSafe-AI integration first when available and authorized. Record the requested outcomes, constraints, risks and verification plan. Disclose any unavailable tool. The local fallback in `src/lib/typesafeIntent.ts` cannot verify remote judgments.
- Read the affected client, server, database and deployment paths together. Compare claims against current code, measurements and relevant official documentation. Prefer the simplest design that handles the observed failure.
- Work within Sentinel. Keep commits atomic and use Conventional Commits. The designated commit checkout is `/home/smarty/projects/sentinel`. Supply a patch when working from an archive. Publish standalone npm packages only on explicit request.

## EUREKA-DESIGN-STANDARD

Apply the [EUREKA design and engineering rubric](docs/EUREKA-DESIGN-STANDARD.md) alongside Sentinel’s product-specific guidance below.

- Keep the light Serene Green identity. Use existing [Tailwind tokens](tailwind.config.ts), forest `#103623` and warm paper `#FAF9F5`. Preserve legible contrast, clear hierarchy and restrained motion. Do not introduce dark mode.
- Write plain, specific copy. Show real measurements and project names. Mark sample data unmistakably and isolate it from production. Never invent credentials, customers, counts, compliance badges or uptime guarantees.
- Check each affected view, modal and navigation path from 320 px through desktop. Fix overflow at its source. Preserve 44 × 44 px touch targets, keyboard operation, focus restoration, screen-reader labels, zoom and reduced motion. Provide loading, empty, stale, denied and recoverable failure states.

## Data and access

- Keep configuration and shared types centralized. Follow the Next.js App Router, `serverStore.ts` and `telemetryContext.tsx` boundaries. Preserve generated project IDs and ingestion keys. Avoid leaking server-only dependencies into client bundles.
- Authenticate management requests on the server. Bind ingestion to the authenticated project, including nested batch entries. Use `hasPermission` from `src/lib/rbac.ts` for role-sensitive actions. Keep viewers read-only. The current shared operator login cannot establish distinct user identities.
- Bound input sizes, validate outbound destinations and scrub nested sensitive data before storage or display. Keep secrets, database files and backups out of Git, images and reports. Test migrations and recovery with disposable data.

## Evidence for release

- Use Node 24 and the lockfile. Run `npm ci`, `npm run check:all` and `npm run test:coverage` in an isolated checkout. Fix regressions at the source. Keep zero lint warnings and cognitive complexity at or below 15. Target 100% coverage without weakening assertions, dropping files or suppressing failures.
- Report suite counts, skips, failure details and measured coverage with its scope. Distinguish SonarJS lint from a SonarQube analysis. Verify any quality gate against the revision and address issues and hotspots before claiming clearance.
- Exercise real browsers, production builds and relevant API flows. Keep live smoke checks read-only unless changes are authorized. Separate local, staging and live results. Record blockers, unverified paths, deployment steps and rollback implications in the handoff. Update the [operating notes](docs/ARCHITECTURE.md) when behavior changes.
