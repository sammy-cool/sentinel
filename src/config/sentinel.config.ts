/**
 * Sentinel Observability & APM Platform - Enterprise Configuration Engine
 * Centralized, Environment-Aware, Strongly-Typed Infrastructure Settings
 */

import {
  PLATFORM_INFO,
  RATE_LIMIT_DEFAULTS,
  ALERT_DEFAULTS,
  RETENTION_DEFAULTS,
  SERENE_GREEN_PALETTE,
} from '@/constants';

export interface SentinelConfig {
  server: {
    port: number;
    dashboardUrl: string;
    nodeEnv: string;
    isProduction: boolean;
  };
  database: {
    path: string;
    journalMode: 'wal' | 'delete' | 'truncate';
    busyTimeoutMs: number;
  };
  rateLimit: {
    maxRequests: number;
    windowMs: number;
    retryAfterSeconds: number;
    maxTrackedKeys: number;
  };
  alerting: {
    cooldownMs: number;
    daemonIntervalMs: number;
    probeTimeoutMs: number;
    probeIntervalSeconds: number;
    slackWebhookUrl?: string;
    discordWebhookUrl?: string;
    genericWebhookUrl?: string;
  };
  retention: {
    logsDays: number;
    spansDays: number;
    vitalsDays: number;
    errorsDays: number;
    eventsDays: number;
    auditLogsDays: number;
  };
  brand: {
    name: string;
    version: string;
    theme: string;
    supportsDarkMode: boolean;
    palette: typeof SERENE_GREEN_PALETTE;
  };
  security: {
    allowedOrigins: string[];
    piiMaskingEnabled: boolean;
  };
}

/**
 * Dynamically resolves current platform configuration from process.env with defensive fallbacks
 */
export function getSentinelConfig(): SentinelConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const port = parseInt(process.env.PORT || '3000', 10);
  const dashboardUrl = process.env.SENTINEL_DASHBOARD_URL || `http://localhost:${port}`;

  return {
    server: {
      port,
      dashboardUrl,
      nodeEnv,
      isProduction,
    },
    database: {
      path: process.env.DATABASE_URL || 'sentinel.db',
      journalMode: 'wal',
      busyTimeoutMs: 5000,
    },
    rateLimit: {
      maxRequests: parseInt(
        process.env.SENTINEL_RATE_LIMIT_MAX || String(RATE_LIMIT_DEFAULTS.maxRequests),
        10
      ),
      windowMs: parseInt(
        process.env.SENTINEL_RATE_LIMIT_WINDOW_MS || String(RATE_LIMIT_DEFAULTS.windowMs),
        10
      ),
      retryAfterSeconds: RATE_LIMIT_DEFAULTS.retryAfterSeconds,
      maxTrackedKeys: RATE_LIMIT_DEFAULTS.maxTrackedKeys,
    },
    alerting: {
      cooldownMs: parseInt(
        process.env.SENTINEL_ALERT_COOLDOWN_MS || String(ALERT_DEFAULTS.cooldownMs),
        10
      ),
      daemonIntervalMs: ALERT_DEFAULTS.daemonIntervalMs,
      probeTimeoutMs: ALERT_DEFAULTS.probeTimeoutMs,
      probeIntervalSeconds: ALERT_DEFAULTS.probeIntervalSeconds,
      slackWebhookUrl: process.env.SLACK_WEBHOOK_URL,
      discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL,
      genericWebhookUrl: process.env.GENERIC_WEBHOOK_URL,
    },
    retention: {
      logsDays: RETENTION_DEFAULTS.telemetry_logs,
      spansDays: RETENTION_DEFAULTS.telemetry_spans,
      vitalsDays: RETENTION_DEFAULTS.telemetry_vitals,
      errorsDays: RETENTION_DEFAULTS.telemetry_errors,
      eventsDays: RETENTION_DEFAULTS.telemetry_events,
      auditLogsDays: RETENTION_DEFAULTS.audit_logs,
    },
    brand: {
      name: PLATFORM_INFO.name,
      version: PLATFORM_INFO.version,
      theme: PLATFORM_INFO.theme,
      supportsDarkMode: PLATFORM_INFO.supportsDarkMode,
      palette: SERENE_GREEN_PALETTE,
    },
    security: {
      allowedOrigins: process.env.CORS_ALLOWED_ORIGINS
        ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
        : ['*'],
      piiMaskingEnabled: process.env.SENTINEL_PII_MASKING !== 'false',
    },
  };
}

// Singleton frozen instance for direct import
export const sentinelConfig = Object.freeze(getSentinelConfig());
