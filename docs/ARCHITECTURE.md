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
