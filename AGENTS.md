# Sentinel Engineering Standards & Project Guidelines

This document outlines mandatory architectural guidelines, UI/UX design standards, and verification requirements for all work within the **Sentinel** codebase.

---

## 1. Visual & Brand Identity (Serene Green)
- **Palette**:
  - Primary Forest Dark: `#103623` (or Tailwind `forest-900`/`forest-800`).
  - Warm Paper Background: `#FAF9F5` (or Tailwind `paper-50`/`paper-100`).
  - Border Accents: `#E5E2D9` (or Tailwind `border`).
  - Ink Typography: `#1F2923` (or Tailwind `ink-900`), muted `#526056` (`ink-500`).
- **Strictly NO Dark Mode**: Do not introduce dark mode toggle buttons, `dark:` utility variants, or dark theme overrides.
- **Typography & Layout**:
  - Serene typography, clean borders, crisp micro-interactions, subtle box shadows.
  - Responsive layouts: mobile-first fluid grids, clamp paddings, zero horizontal overflow (`overflow-x-hidden`) down to 320px viewport width.
  - Interactive touch targets: minimum 44×44px for buttons and interactive controls.

---

## 2. Zero-Assumption Data Integrity
- **No Mock Placeholders**: Never render fake hardcoded company names ("Acme") or static counts (e.g. `"All Projects (5)"`).
- **Dynamic State Flow**: Always query or bind to dynamic SQLite state via `serverStore.ts`, `telemetryContext.tsx`, and Next.js API routes (`/api/v1/*`).
- **Dynamic Project Credentials**: Always preserve and propagate dynamically generated `projectId` and `ingestionKey` across client and server.
- **Defensive Null-Safety**: Always provide dedicated empty states and optional chaining (`?.`) when rendering arrays or objects (e.g., errors, incidents, logs, traces, servers, probes).

---

## 3. Role-Based Access Control (RBAC)
- All state-mutating UI actions and administrative operations must be gated by `canUser(user.role, action)` from `@/lib/rbac`:
  - `project:create`: Owner, Admin.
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

---

## 4. Multi-Layer Verification Pipeline (4-Pillars Protocol)
Before marking any task, refactor, or bugfix complete, execute the 4-layer quality gate:
1. **E2E & Integration Tests**: `npm test` -> 100% test pass rate.
2. **Type Safety**: `npm run typecheck` -> 0 TypeScript diagnostics.
3. **Linter & Formatting**: `npm run lint` -> 0 ESLint warnings or errors.
4. **Production Build Gate**: `npm run build` -> Exit code 0 across all static/dynamic routes.

---

## 5. Scope & Git Policy
- All git commits must be made exclusively to the Sentinel repository (`/home/smarty/projects/sentinel`).
- Use atomic conventional commit messages (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`).
- Postpone Option 4 (standalone NPM packages) until the user explicitly requests it.

---

## 6. TypeSafe-AI First & Global Senior Staff Standards
- **TypeSafe-AI First Priority**: In every problem analysis, root-cause investigation, triage, classification, and code design, prioritize TypeSafe System One thinking (`choice`, `score`, `noul`) above all other approaches. Always structure decisions into typed judgments.
- **Holistic Skills & Tools Utilization**: Actively invoke and cross-coordinate all specialized tools, skills, and plugins (`software-engineering-efficiency`, `typesafe-ai`, `ui-ux-responsive-design`, `figma-design-sync`, `indic-i18n-localization`, `reverse-engineer-anything`, and REA MCP tools) according to task requirements with zero assumptions and empirical multi-layer verification.
