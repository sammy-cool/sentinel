# Sentinel Engineering Standards & Standing Directives (Top 1% Senior Software Engineer)

This document outlines mandatory architectural guidelines, UI/UX design standards, quality gates, and verification requirements for all work within the **Sentinel** enterprise APM & observability platform.

---

## 1. Visual & Brand Identity (Serene Green)

- **Palette**:
  - Primary Forest Dark: `#103623` (Tailwind `forest-900`/`forest-800`).
  - Warm Paper Background: `#FAF9F5` (Tailwind `paper-50`/`paper-100`).
  - Border Accents: `#E5E2D9` (Tailwind `border`).
  - Ink Typography: `#1F2923` (Tailwind `ink-900`), muted `#526056` (`ink-500`).
  - Sage Accents: `#E0EEE4` (Tailwind `sage-100`).
- **Strictly NO Dark Mode**: Do not introduce dark mode toggle buttons, `dark:` utility variants, or dark theme overrides.
- **Typography & Layout**:
  - Serene typography, clean borders, crisp micro-interactions, subtle box shadows.
  - Responsive layouts: mobile-first fluid grids, clamp paddings, zero horizontal overflow (`overflow-x-hidden`) down to 320px viewport width.
  - Interactive touch targets: minimum 44×44px for buttons and interactive controls.

---

## 2. Zero-Assumption Data Integrity & Centralized Architecture

- **No Mock Placeholders**: Never render fake hardcoded company names ("Acme") or static counts (e.g. `"All Projects (5)"`).
- **Dynamic State Flow**: Always query or bind to dynamic SQLite state via `serverStore.ts`, `telemetryContext.tsx`, and Next.js API routes (`/api/v1/*`).
- **Dynamic Project Credentials**: Always preserve and propagate dynamically generated `projectId` and `ingestionKey` across client and server.
- **Defensive Null-Safety**: Always provide dedicated empty states and optional chaining (`?.`) when rendering arrays or objects (e.g., errors, incidents, logs, traces, servers, probes).
- **Centralized Single Source of Truth**: All configurations (`@/config`), constants (`@/constants`), stores (`@/lib`), and components (`@/components`) must be centrally exported and managed.

---

## 3. Role-Based Access Control (RBAC) & Security

- All state-mutating UI actions and administrative operations must be gated by `canUser(user.role, action)` from `@/lib/rbac`:
  - `project:create`: Owner, Admin, Developer.
  - `project:delete`: Owner, Admin.
  - `project:pause`: Owner, Admin, Developer.
  - `incident:resolve`: Owner, Admin, Responder.
  - `incident:acknowledge`: Owner, Admin, Developer, Responder.
  - `alert:manage`: Owner, Admin, Responder.
  - `team:invite`: Owner, Admin.
  - `settings:prune`: Owner, Admin.
  - `settings:save`: Owner, Admin.
- Viewers have read-only access across all views.
- Unauthorized interactions must either be disabled/hidden with informative tooltips or trigger an RBAC violation toast.
- **Zero-ReDoS & PII Scrubbing**: Deep recursive sanitization before persistence and broadcast.

---

## 4. Multi-Layer Verification Pipeline (5-Pillars Protocol)

Before marking any task, refactor, or bugfix complete, execute the 5-layer quality gate (`npm run check:all`):

1. **Code Formatting Standard**: `npm run format:check` -> 100% clean Prettier formatting across all files.
2. **Type Safety Diagnostics**: `npm run typecheck` -> 0 TypeScript diagnostics (`tsc --noEmit`).
3. **SonarQube Clean Code**: `npm run lint` -> 0 ESLint warnings or errors, Cognitive Complexity <= 15.
4. **Production Build Gate**: `npm run build` -> Exit code 0 across all static and dynamic routes.
5. **Full Testing Matrix**: `npm test` -> 100% test pass rate across all test suites (100 Unit, 42 UI, 32 E2E, 5 Stress, 18 A11y, 5 Chaos = 202 Tests).

---

## 5. Scope & Git Policy

- All git commits must be made exclusively to the Sentinel repository (`/home/smarty/projects/sentinel`).
- Use atomic conventional commit messages (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`).
- Postpone Option 4 (standalone NPM packages) until the user explicitly requests it.
- **Zero Bottlenecks & Exhaustive Completeness**: Nothing should be pending, missed, overlooked, or incomplete across UI, UX, API, database, and telemetry pipelines.

---

## 6. TypeSafe-AI First & Global Senior Staff Standards

- **AI-Friendly Transformation First**: Every incoming user instruction must first be processed and transformed into an AI-friendly, typed representation using TypeSafe System One judgments (`choice`, `score`, `noul`) before any action is taken.
- **Zero Misinterpretation & Exhaustive Scope**: Decompose all user requirements into unambiguous, typed constraints to ensure no instructions get missed or misinterpreted.
- **Zero Bottlenecks & No Over-Engineering**: Address every requirement completely and robustly without creating unnecessary complexity or artificial overhead.
- **Upfront Tool & Skill Orchestration**: At the transformation stage, systematically determine the exact tools, plugins, and skills to deploy (`software-engineering-efficiency`, `typesafe-ai`, `sonarqube-code-quality`, `ui-ux-responsive-design`, `figma-design-sync`, `indic-i18n-localization`, `reverse-engineer-anything`).
- **SonarQube & Clean Code Standard**: Enforce 0 code smells, 0 security hotspots, cognitive complexity <= 15, and 100% test coverage verification across all core logic and endpoints.
- **Empirical Zero-Assumption Verification**: Every claim and completion must be cross-checked with real command outputs, actual data, and zero hallucinations.

---

## 7. Dialectical Self-Critical Reasoning & Official Standards Doctrine

- **Dialectical Socratic Argumentation**: For every technical or architectural decision, actively evaluate opposing perspectives (Thesis vs Antithesis -> Synthesis). Rigorously justify why the selected design pattern is superior to alternatives.
- **Official Documentation Authority**: Ground all engineering implementations strictly in official documentation (Next.js App Router, W3C OpenTelemetry TraceContext, OWASP ASVS 4.0, SonarQube Clean Code, WCAG 2.1 AAA). Never rely on assumptions or unverified third-party blogs.
