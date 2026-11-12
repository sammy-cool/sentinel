# Security Policy & Responsible Disclosure

Sentinel takes operational telemetry security, data privacy, and infrastructure integrity with the highest priority.

---

## 1. Supported Versions

| Version | Supported          | Security Maintenance Status |
| ------- | ------------------ | --------------------------- |
| 1.x     | :white_check_mark: | Active Security Patching    |
| < 1.0   | :x:                | Deprecated                  |

---

## 2. Inherent Security Controls

Sentinel is engineered with defensive architectural guarantees:

- **Zero-Trust Ingestion Authentication**: Ingestion requests require cryptographically validated API keys (`snt_live_*`), verified on dynamic SQLite project registries.
- **Sliding-Window Rate Limiting**: Ingestion pipelines are protected by in-memory rate limiting (1,000 req/min per key) with standard RFC 6585 throttling headers.
- **Automated PII Scrubbing**: All logs, errors, and traces undergo automated zero-backtracking regex redaction for emails, credit cards, and Bearer authorization tokens.
- **OWASP HTTP Security Headers**: Production endpoints enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and strict CORS validation.
- **Defensive Error Boundaries**: All client routes and Node.js server processes are wrapped in multi-tier error boundaries preventing unhandled promise rejections or unexpected crashes.

---

## 3. Reporting a Vulnerability

If you discover a security vulnerability within Sentinel, please follow responsible disclosure:

1. **Do not open a public GitHub issue.**
2. Send a detailed report to `security@sentinel.dev` including:
   - Target version and endpoint / component affected.
   - Minimal reproducible proof-of-concept (PoC).
   - Potential impact assessment.
3. Our security team will acknowledge receipt within 24 hours and issue a patch within 72 hours.
