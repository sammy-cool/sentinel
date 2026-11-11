# Sentinel — AI-Powered Unified Application Observability & Monitoring Platform

> **"A clearer view. A calmer workday."**  
> Deep visibility into web apps, servers, APIs, and real user performance with a quiet, human touch — no fluorescent dark-room glare, no frantic alert overload. Clean, quiet, comprehensive.

[![Next.js](https://img.shields.io/badge/Next.js-14.2-103623?style=flat&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-1B5637?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind-CSS-5CA277?style=flat&logo=tailwindcss)](https://tailwindcss.com/)
[![OpenTelemetry](https://img.shields.io/badge/OpenTelemetry-OTLP%20Native-2D774E?style=flat&logo=opentelemetry)](https://opentelemetry.io/)
[![Multi-Tenant](https://img.shields.io/badge/Multi--Tenant-SaaS%20%2B%20Self--Hosted-14422A?style=flat)](#deployment-models)

---

## ✦ Key Highlights & Product Capabilities

1. **Editorial & Human-Centered Design (No Generic Dark Theme Neon Fatigue)**
   - Warm paper/linen surfaces (`#FAF9F5`), deep British racing forest green (`#103623`), sage badges (`#E0EEE4`), and warm coral alerts (`#DF5626`).
   - Editorial Serif headlines paired with high-legibility Sans and tabular JetBrains Mono numerals.
   - Built-in loading skeletons, subtle pulse indicators, and responsive mobile navigation drawers.

2. **12 Unified Observability Modules**
   - **Workspace Overview**: Fleet status, 99.98% availability, 1.48M requests, 204ms p95 latency, live throughput curves.
   - **Multi-Project Management**: Connect 1 to 100+ websites and services with isolated ingestion keys.
   - **Real User Monitoring (RUM)**: Google Core Web Vitals (LCP, INP, CLS, TTFB, FCP), device/browser share, and geographic latencies.
   - **Node.js & Infrastructure**: V8 heap memory (RSS, allocated vs used), event loop lag (ms), active handles, and GC pause cycles.
   - **API Latency & Percentiles**: p50, p95, p99 metrics, HTTP status code distributions (2xx/3xx/4xx/5xx), and slowest routes.
   - **Databases & Connection Pools**: PostgreSQL connection pool saturation, parameterized slow queries, and Redis cache hit ratios.
   - **Structured Logs Explorer**: Real-time log stream with live auto-refresh, severity filtering, and JSON attribute inspector.
   - **Distributed Tracing Waterfall**: Cross-service trace visualization showing client fetch → API gateway → database query → external gateway.
   - **Errors & Release Tracking**: Exception fingerprinting, symbolicated stack traces, affected user counts, and resolution workflows.
   - **Synthetic Uptime Monitoring**: 6 global edge probes, SSL certificate expiry countdown (64 days), and 90-day uptime calendar.
   - **Sentinel AI SRE Assistant**: Deterministic statistical anomaly detection (EWMA & MAD) paired with evidence-grounded root-cause analysis (RCA).
   - **Alerts & Incident Management**: Threshold rules, multi-channel notification dispatch (Slack, Webhook, Email), and on-call rotations.

3. **Multi-Tenant Commercial SaaS + Self-Hosted VPC Edition**
   - Cryptographically isolated tenant ingestion keys.
   - One-liner Docker Compose and Kubernetes Helm chart configurations.
   - Strict zero-PII client scrubbing (automatic form input, cookie, and authorization header redaction).

---

## ✦ Quick Start

### 1. Run Development Server
```bash
npm run dev
# Server listening on http://localhost:3000
```

### 2. Build for Production
```bash
npm run build
npm run start
```

### 3. Keyboard Shortcuts
- `⌘K` or `Ctrl+K`: Global Command Palette to instantly jump to any dashboard, project, or trigger simulated anomalies.
- `ESC`: Dismiss modal overlays.

---

## ✦ SDK Integration Guide

### Browser & React SDK
```bash
npm install @sentinel-observability/browser
```

```typescript
import { initMonitoring } from '@sentinel-observability/browser';

initMonitoring({
  projectId: "proj-1",
  ingestionKey: "snt_live_ecom_7f8a9b2c3d4e",
  environment: "production",
  captureErrors: true,
  captureWebVitals: true,
  captureNetwork: true,
  privacy: {
    maskInputs: true,
    redactAuthHeaders: true
  }
});
```

### Node.js Backend SDK
```bash
npm install @sentinel-observability/node
```

```typescript
import { initMonitoring } from '@sentinel-observability/node';

initMonitoring({
  projectId: process.env.SENTINEL_PROJECT_ID,
  ingestionKey: process.env.SENTINEL_INGESTION_KEY,
  environment: process.env.NODE_ENV,
  serviceName: "core-api-gateway",
  tracing: true,
  metrics: true,
  errors: true
});
```

### Self-Hosted Docker Deployment
```bash
curl -fsSL https://get.sentinel-observability.com/docker-compose.yml | docker compose up -d
```

---

## ✦ Architecture Overview

```
                      CUSTOMER APPLICATIONS
                                |
             ┌──────────────────┴──────────────────┐
             |                                     |
         Browser SDK                          Node.js SDK
             |                                     |
             └──────────────────┬──────────────────┘
                                |
                        OTLP / REST API
                                |
                                v
                      INGESTION GATEWAY
            (Tenant Resolution & PII Scrubbing)
                                |
                                v
                       REDPANDA / KAFKA
                                |
                 ┌──────────────┼──────────────┐
                 |              |              |
              Metrics         Logs          Traces
              Worker         Worker         Worker
                 |              |              |
                 └──────────────┼──────────────┘
                                |
                                v
                            CLICKHOUSE
                    (Columnar Analytical Store)
                                |
                                v
                      SENTINEL CONTROL PLANE
                 (Next.js + NestJS Modular Engine)
```

---
© 2026 Sentinel Observability Inc. All rights reserved.
