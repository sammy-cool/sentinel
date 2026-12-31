# Contributing to Sentinel

Follow the [local setup](README.md#run-locally) and [project conventions](AGENTS.md). Describe the user-visible problem, include a reproducible case and keep the change focused. Use Conventional Commits such as `fix: preserve the selected project after refresh`.

## Before opening a pull request

Use the [pinned Node 24 runtime](.node-version). Run these checks in a disposable checkout without provider secrets or local environment files. The integration suites write records, rotate keys and exercise cleanup. Never point them at a shared workspace.

```bash
npm ci
npm run check:all
npm run test:coverage
```

`check:all` runs formatting, TypeScript, ESLint, the Next.js production build and the test suites in order. Run `npm run build` after source changes before repeating the HTTP suite. The [test runner](scripts/test.mjs) creates a temporary data directory and a random operator password for each test file. Keep `127.0.0.1:32941` available for the HTTP suite, which starts and stops its own local server.

| Check                                      | Command                                                          |
| ------------------------------------------ | ---------------------------------------------------------------- |
| Formatting, types and lint                 | `npm run format:check`, `npm run typecheck`, `npm run lint`      |
| Production build                           | `npm run build`                                                  |
| All suites                                 | `npm test`                                                       |
| Unit, UI and HTTP integration              | `npm run test:unit`, `npm run test:ui`, `npm run test:e2e`       |
| Stress, accessibility and failure handling | `npm run test:stress`, `npm run test:a11y`, `npm run test:chaos` |

## Reporting results

`npm run test:coverage` reruns the suites with c8. The report includes TypeScript and TSX under `src`, including files that never ran. Review statements, branches, functions and lines in the summary and `coverage/lcov.info`. Confirm source mapping for compiled Next.js routes. Browser SDKs, deployment manifests and scripts are outside this measurement. The coverage command enforces minimum aggregate floors of 71% lines/statements, 73% branches and 83% functions, rounded down from the verified 10d0375 baseline (71.01%, 73.30%, 83.92%). These are regression floors, not the 100% target or a SonarQube gate; improve them with meaningful tests rather than relaxing scope or thresholds.

- Add a regression test for each fix. Report suite totals, skipped checks and coverage scope separately. Target 100% coverage. A passing suite measures test outcomes. SonarJS lint runs locally. Only report a SonarQube quality gate from an actual analysis of the revision.
- Keep the light forest and paper palette, use live project data and provide empty, loading and recovery states. Check keyboard access, focus restoration, labels, zoom, 44 px touch targets and overflow at 320 px and desktop widths. Include screenshots without credentials or customer records.
- For API and storage changes, document client impact, access requirements, migrations and rollback. Test a fresh database and an upgrade from a private fixture. Review [security reporting](SECURITY.md) before sharing sensitive findings.

## SonarQube Server

The Linux verification job uploads LCOV and can run a SonarQube Server scan on pushes to `main`. Create the project with the key in [sonar-project.properties](sonar-project.properties), configure the GitHub repository variable `SONAR_HOST_URL` and add a project analysis token as the `SONAR_TOKEN` secret. The runner must be able to reach the server. Review the quality gate and security hotspots in SonarQube for the same revision. The scan is skipped until the host variable is configured.

### Hosted quality gate

The c8 coverage floor measures the documented TypeScript/TSX source scope; it is not the same as a SonarQube analysis of the broader configured source tree. The Linux main-push workflow can wait for the actual SonarQube quality gate when the owner configures the authorized server URL and token secret. Set repository variable `SONAR_REQUIRED=true` when this gate must be enforced; incomplete configuration then fails CI instead of silently skipping analysis. The token stays in the secret store. A Community Build main-branch scan is not PR analysis; review the actual scan's scope and gate result on the exact release SHA before deployment. Do not choose an automatic-deploy option as a substitute for manual release approval.
