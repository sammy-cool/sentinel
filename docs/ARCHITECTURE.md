# Sentinel Architecture & System Design Specification

This document provides the technical specification of the **Sentinel** enterprise observability engine.

---

## 1. High-Level System Architecture

```mermaid
flowchart TD
    subgraph Client Applications
        B[Browser Web Apps] -->|Core Web Vitals & Errors| IG[Ingestion Gateway]
        N[Node.js / Edge Microservices] -->|OTLP Traces & Logs| IG
        P[External Synthetic Probes] -->|HTTP Check Latencies| IG
    end

    subgraph Sentinel Control Plane
        IG --> RL[Sliding-Window Rate Limiter]
        RL --> PII[Zero-ReDoS PII Scrubber]
        PII --> DB[(SQLite 3 WAL Engine)]

        DB --> AE[Alert Evaluation Daemon]
        AE -->|Flap Suppression Window: 15m| WD[Webhook Dispatcher]
        WD -->|Rich Embeds| Discord[Discord Webhooks]
        WD -->|Block Kit| Slack[Slack Webhooks]

        DB --> TS[TypeSafe System One Engine]
        TS -->|Categorical Judgments| AI[AI SRE Assistant]

        DB --> UI[Next.js App Router UI]
    end
```

---

## 2. Ingestion & Security Pipeline

1. **Authentication & Project Dynamic Binding**:
   - Every payload presents an ingestion key (`snt_live_*`).
   - The key is dynamically resolved against active SQLite projects, verifying project status (`active` vs `paused`). Paused projects immediately yield `403 Ingestion Paused`.
2. **Sliding-Window Rate Limiting Engine**:
   - Maintained in-memory per API key with a 1,000 req/min threshold.
   - Throttled requests receive standard RFC 6585 headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After: 60`).
3. **Zero-Backtracking PII Redaction**:
   - Uses linear word-boundary regular expressions (`\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,4}\b`) to eliminate catastrophic backtracking (ReDoS).
   - Automatically sanitizes payment card numbers, authorization tokens (`Bearer [REDACTED_TOKEN]`), and nested object keys (`password`, `secret`, `authorization`, `cardNumber`).
4. **Defensive Stream Ingestion (`parseJsonRequest`)**:
   - Consumes the request body stream exactly once via `.text()`, preventing unhandled stream locking errors (`Body has already been consumed`).
   - Discriminates client syntax errors (RFC 7231 `400 Bad Request`) from server-side anomalies to prevent bogus 500 error alerts.
5. **Memory & Concurrency Bounds**:
   - Query limits are strictly bounded (logs: 1,000; audit: 500; traces: 200) to protect database concurrency and Node.js heap against memory exhaustion.
   - Primary key collision protection with randomized suffixes on all burst-generated telemetry entities.

---

## 3. Distributed Tracing & Recursive Tree Flattener

```mermaid
flowchart LR
    Root[Root Span: POST /api/checkout] --> Auth[auth-service: verifyToken]
    Root --> DB[db-service: SELECT * FROM cart]
    Root --> Pay[payment-gateway: chargeCard]
    Pay --> Stripe[external: api.stripe.com]
```

- Each trace comprises recursive parent-child span associations.
- The UI recursively flattens trees into indented waterfall items with depth notches (`└─`), relative offsets (`startOffsetMs`), and duration percentages.

---

## 4. Alert Engine & Flap Suppression

- Operates as a headless background daemon evaluating active alert rules every 30 seconds against recent 15-minute telemetry windows.
- Prevents notification storms via an **in-memory 15-minute anti-flap cooldown window** per rule.
- Dispatches formatted payloads directly to Slack Block Kit, Discord Rich Embeds, or custom webhook endpoints.

---

## 5. 12-Testing-Type Quality Architecture & Verification Matrix

Sentinel enforces an automated 12-dimension software engineering testing matrix across all layers:

| Dimension                    | Scope & Framework                                                                           | Test Suite File                 | Coverage Target           |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------- |
| **1. Unit Testing**          | RBAC, PII redaction, sliding-window rate limit, anti-flap cooldown, W3C traceparent parsing | `tests/sentinel-unit.test.ts`   | 65 passing tests (100%)   |
| **2. Component / UI**        | JSDOM React 18 component rendering across all 20 views, modal lifecycle, touch targets      | `tests/sentinel-ui.test.tsx`    | 31 passing tests (100%)   |
| **3. Integration**           | Multi-table SQLite transactions, micro-batch buffer, background alert daemon evaluation     | `tests/sentinel-e2e.test.js`    | 30 passing tests (100%)   |
| **4. End-to-End (E2E)**      | Full user lifecycle: project registration -> ingestion key -> telemetry -> live query       | `tests/sentinel-e2e.test.js`    | Full system lifecycle     |
| **5. API & Contract**        | OpenAPI 3.1.0 specification adherence, RFC 7231 status codes, OTLP HTTP compliance          | `public/openapi.json`           | 25 documented paths       |
| **6. Regression**            | Automated CI quality gate preventing regressions across previous patches                    | `npm test` (all 6 suites)       | 149 passing tests         |
| **7. Smoke & Sanity**        | Fast control-plane health checks and SQLite `PRAGMA quick_check` integrity                  | `tests/sentinel-e2e.test.js`    | Sub-50ms smoke execution  |
| **8. SAST & SonarQube**      | Strict Clean Code checks (`eslint-plugin-sonarjs`), cognitive complexity <= 15              | `npm run lint`                  | 0 warnings, 0 code smells |
| **9. Security & Pen**        | ReDoS regex boundary testing, token forgery rejection, route access controls                | `tests/sentinel-unit.test.ts`   | OWASP ASVS 4.0 aligned    |
| **10. Concurrency & Stress** | 2,500 concurrent logs/sec, 1,000 trace spans in parallel, 5,000 rate limit buckets          | `tests/sentinel-stress.test.ts` | 5 passing tests (100%)    |
| **11. Resilience & Chaos**   | Downstream webhook connection refusal, dead port probe handling, truncated stream injection | `tests/sentinel-chaos.test.ts`  | 5 passing tests (100%)    |
| **12. Accessibility (a11y)** | Automated `axe-core` scan on every view & modal, 0 violations, >= 44x44px touch targets     | `tests/sentinel-a11y.test.tsx`  | 13 passing tests (100%)   |

---

## 6. Serene Green Design System & WCAG 2.1 AAA Accessibility

- **Palette Tokens**:
  - Primary Forest Dark: `#103623` (`forest-900`/`forest-800`).
  - Warm Paper Background: `#FAF9F5` (`paper-50`/`paper-100`).
  - Border Accents: `#E5E2D9` (`border`).
  - Ink Typography: `#1F2923` (`ink-900`), muted `#526056` (`ink-500`).
  - Sage Accent: `#E0EEE4`.
- **Strictly NO Dark Mode**: Enforces calm, paper-like readability across daylight environments.
- **Accessibility Contracts**:
  - Minimum 44x44px touch target bounds across all interactive controls.
  - Strict semantic heading hierarchy (`<h1>` -> `<h2>` -> `<h3>`) resolving Axe `heading-order` rules.
  - Unique landmark `aria-label` attributes across `<aside>` and nested `<nav>` elements.
  - Error boundary container cards decorated with `role="alert"` and `aria-live="assertive"`.

---

## 7. TypeSafe AI Incident Triage Engine

- **Architecture**: Powered by `@typesafe-ai/sdk`, transforming ambiguous natural language queries and raw operational telemetry metrics into deterministic, typed judgments.
- **Judgments Implemented**:
  - `choice`: Discriminates incident classification across `database_deadlock`, `network_dns`, `downstream_5xx`, `memory_pressure`, and `cpu_starvation`.
  - `score`: Produces calibrated severity ratings (P1 to P5) and actionability probabilities.
  - `noul`: Eliminates LLM hallucinations and open-ended parsing risks.
- **Calibrated Local Fallback**: When `TYPESAFE_API_KEY` is not present in local test environments, the engine falls back to a deterministic heuristics matrix ensuring zero crashes and continuous operation.
