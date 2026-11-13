/**
 * Sentinel Observability & APM Platform - Enterprise System Constants
 * Strict Serene Green Design System & Standardized Platform Specifications
 */

// 1. Serene Green Design System Palette Tokens (WCAG 2.1 AAA Compliant)
export const SERENE_GREEN_PALETTE = {
  forestDark: '#103623',
  forestMedium: '#1B4D33',
  warmPaper: '#FAF9F5',
  warmPaperElevated: '#FFFFFF',
  sageAccent: '#E0EEE4',
  sageLight: '#F0F6F2',
  border: '#E5E2D9',
  borderFocus: '#103623',
  inkPrimary: '#1F2923',
  inkMuted: '#526056',
  inkSubtle: '#7A8C80',
  errorRed: '#C53030',
  errorBg: '#FFF5F5',
  warningAmber: '#D69E2E',
  warningBg: '#FEFCBF',
  successGreen: '#2F855A',
  successBg: '#F0FFF4',
  infoBlue: '#3182CE',
  infoBg: '#EBF8FF',
} as const;

// 2. Minimum Accessible Touch Target Size (WCAG 2.1 AAA Guideline)
export const MIN_TOUCH_TARGET_PX = 44;

// 3. Platform Identity & Metadata
export const PLATFORM_INFO = {
  name: 'Sentinel',
  version: '1.0.0',
  tagline: 'High-Fidelity Telemetry & APM Platform',
  brandColor: SERENE_GREEN_PALETTE.forestDark,
  theme: 'serene-green',
  supportsDarkMode: false, // Strict Serene Green single-theme invariant
} as const;

// 4. Rate Limiting Defaults
export const RATE_LIMIT_DEFAULTS = {
  maxRequests: 1000,
  windowMs: 60000, // 1 minute
  retryAfterSeconds: 60,
  maxTrackedKeys: 5000,
} as const;

// 5. Alerting & SRE Anti-Flap Daemon Specs
export const ALERT_DEFAULTS = {
  cooldownMs: 15 * 60 * 1000, // 15 minutes anti-flap window
  maxTrackedRules: 2000,
  probeTimeoutMs: 4000,
  probeIntervalSeconds: 30,
  daemonIntervalMs: 30000,
  pruneIntervalMs: 24 * 60 * 60 * 1000, // 24 hours
} as const;

// 6. Data Retention Default Durations (in Days)
export const RETENTION_DEFAULTS = {
  telemetry_logs: 30,
  telemetry_spans: 14,
  telemetry_vitals: 90,
  telemetry_errors: 90,
  telemetry_events: 30,
  audit_logs: 365,
} as const;

// 7. Standard API Route Paths
export const API_ROUTES = {
  health: '/api/v1/health',
  schema: '/api/v1/schema',
  audit: '/api/v1/audit',
  projects: '/api/v1/projects',
  incidents: '/api/v1/incidents',
  team: '/api/v1/team',
  probes: '/api/v1/probes',
  probeCheck: '/api/v1/probes/check',
  alertRules: '/api/v1/alerts/rules',
  alertEvaluate: '/api/v1/alerts/evaluate',
  retentionSettings: '/api/v1/settings/retention',
  aiTriage: '/api/v1/ai/triage',
  ingestBatch: '/api/v1/ingest/batch',
  ingestErrors: '/api/v1/ingest/errors',
  ingestEvents: '/api/v1/ingest/events',
  ingestHeartbeat: '/api/v1/ingest/heartbeat',
  ingestSpans: '/api/v1/ingest/spans',
  ingestVitals: '/api/v1/ingest/vitals',
  telemetryStream: '/api/v1/telemetry/stream',
  adminPrune: '/api/v1/admin/prune',
  otlpLogs: '/v1/logs',
  otlpMetrics: '/v1/metrics',
  otlpTraces: '/v1/traces',
} as const;

// 8. Incident Severity Classifications
export const INCIDENT_SEVERITIES = ['P1', 'P2', 'P3', 'P4'] as const;

// 9. Supported Telemetry Signal Types
export const TELEMETRY_SIGNALS = [
  'node.cpu.usage',
  'node.memory.usage',
  'http.5xx.rate',
  'p99.latency',
  'rum.cls',
  'rum.lcp',
] as const;
