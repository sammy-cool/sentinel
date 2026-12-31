import { randomUUID } from 'node:crypto';
import type { AlertRule } from '@/types';
import { serverStore } from './serverStore';
import { db } from './db';
import { dispatchWebhookAlert } from './webhookDispatcher';
import { ALERT_DEFAULTS } from '@/constants';
import { sentinelConfig } from '@/config';
import { requestOutboundHttpStatus } from './outboundHttp';

export interface AlertEvaluationResult {
  ruleId: string;
  ruleName: string;
  triggered: boolean;
  actualValue: number | null;
  threshold: number;
  message: string;
}

type AlertSnapshot = Partial<
  Record<'p95' | 'p99' | 'rate' | 'errors' | 'lcp' | 'average', number | null>
>;

async function readWindow(project: string, duration: string): Promise<AlertSnapshot> {
  const parts = /^(\d{1,4})([mh])$/.exec(duration);
  if (!parts || Number(parts[1]) === 0) return {};
  const since = '-' + Number(parts[1]) * (parts[2] === 'h' ? 60 : 1) + ' minutes';
  return await db
    .prepare(
      `
    WITH samples AS (
      SELECT duration_ms,status,ROW_NUMBER() OVER(ORDER BY duration_ms) AS position,COUNT(*) OVER() AS total
      FROM telemetry_spans WHERE project_id=? AND parent_id IS NULL AND created_at >= datetime('now',?)
    )
    SELECT MIN(CASE WHEN 100*position>=95*total THEN duration_ms END) AS p95,
           MIN(CASE WHEN 100*position>=99*total THEN duration_ms END) AS p99,
           AVG(duration_ms) AS average,
           AVG(CASE WHEN status='error' THEN 100.0 ELSE 0 END) AS rate,
           (SELECT COUNT(*) FROM telemetry_errors WHERE project_id=? AND status='open'
            AND COALESCE(datetime(last_seen),created_at)>=datetime('now',?)) AS errors,
           (SELECT AVG(value) FROM telemetry_vitals WHERE project_id=? AND name='LCP'
            AND recorded_at>=datetime('now',?)) AS lcp
    FROM samples`
    )
    .get(project, since, project, since, project, since);
}

function measure(signal: string, snapshot: AlertSnapshot) {
  const metric = signal.toLowerCase();
  if (metric.includes('p99')) return snapshot.p99 ?? null;
  if (metric.includes('p95')) return snapshot.p95 ?? null;
  if (metric.includes('latency')) return snapshot.average ?? null;
  if (metric === 'http.error_rate') return snapshot.rate ?? null;
  if (metric === 'error_count') return snapshot.errors ?? null;
  if (metric === 'rum.vital.lcp') return snapshot.lcp ?? null;
  return null;
}

export class AlertEngine {
  private static instance: AlertEngine;
  private isRunning = false;
  private timer: NodeJS.Timeout | null = null;
  private pruneTimer: NodeJS.Timeout | null = null;
  private triggerCooldowns: Map<string, number> = new Map();

  public static getInstance(): AlertEngine {
    if (!AlertEngine.instance) {
      AlertEngine.instance = new AlertEngine();
    }
    return AlertEngine.instance;
  }

  /**
   * Run synthetic probe checks across registered probe targets
   */
  public async executeSyntheticProbes(): Promise<number> {
    const probes = (await serverStore.getSyntheticProbes(undefined, true)).filter(
      (p) => p.enabled !== false
    );
    if (probes.length === 0) return 0;

    await Promise.allSettled(
      probes.map(async (probe) => {
        const targetUrl = (probe as any).url || 'http://localhost:3000/api/v1/health';
        const start = Date.now();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), ALERT_DEFAULTS.probeTimeoutMs);
        try {
          const res = await requestOutboundHttpStatus(targetUrl, {
            signal: controller.signal,
          });
          const latency = Date.now() - start;
          const status = res.ok ? 'up' : 'down';
          await serverStore.updateProbeResult(probe.id, res.status, latency, status);
        } catch {
          const latency = Date.now() - start;
          await serverStore.updateProbeResult(probe.id, 504, latency, 'down');
        } finally {
          clearTimeout(timeout);
        }
      })
    );

    return probes.length;
  }

  public async evaluateAlertRules(dispatch = true): Promise<AlertEvaluationResult[]> {
    const snapshots = new Map<string, AlertSnapshot>();
    const results: AlertEvaluationResult[] = [];
    for (const rule of await serverStore.getAlertRules(undefined, true)) {
      if (!rule.enabled || !rule.projectId) continue;
      const key = JSON.stringify([rule.projectId, rule.duration]);
      const snapshot = snapshots.get(key) ?? (await readWindow(rule.projectId, rule.duration));
      snapshots.set(key, snapshot);
      const actualValue = measure(rule.signal, snapshot);
      const threshold = Number(rule.threshold);
      const triggered =
        actualValue !== null &&
        (rule.condition === '<' ? actualValue < threshold : actualValue > threshold);
      const message =
        actualValue === null
          ? 'No measurement available'
          : `${rule.signal}: ${actualValue} (rule: ${rule.condition} ${threshold})`;
      results.push({
        ruleId: rule.id,
        ruleName: rule.name,
        triggered,
        actualValue,
        threshold,
        message,
      });
      if (dispatch && triggered && actualValue !== null)
        await this.handleAlertTrigger(rule, actualValue);
    }
    return results;
  }

  /**
   * Check and record anti-flap cooldown window for an alert rule
   */
  public checkAlertCooldown(
    ruleKey: string,
    cooldownMs: number = ALERT_DEFAULTS.cooldownMs
  ): { suppressed: boolean } {
    const now = Date.now();

    // Auto-prune stale cooldown entries if map cardinality expands (prevent unbounded memory growth)
    if (this.triggerCooldowns.size > ALERT_DEFAULTS.maxTrackedRules) {
      this.triggerCooldowns.forEach((ts, k) => {
        if (now - ts > cooldownMs * 2) {
          this.triggerCooldowns.delete(k);
        }
      });
    }

    const lastTrigger = this.triggerCooldowns.get(ruleKey);
    if (lastTrigger && now - lastTrigger < cooldownMs) {
      return { suppressed: true };
    }
    this.triggerCooldowns.set(ruleKey, now);
    return { suppressed: false };
  }

  /**
   * Auto-create or escalate incident and log alert trigger in SQLite with flap suppression
   */
  private async handleAlertTrigger(rule: AlertRule, actualValue: number) {
    const targetProjectId = rule.projectId;
    if (!targetProjectId) return;
    const ruleKey = rule.id || rule.name;
    const cooldown = this.checkAlertCooldown(ruleKey, ALERT_DEFAULTS.cooldownMs);
    if (cooldown.suppressed) {
      return; // Suppress alert flap storm: rule recently fired within cooldown window
    }

    // Never recreate incidents for a deleted project, and choose an active
    // incident atomically even when competing scheduler instances evaluate it.
    const incidentId = `inc-${randomUUID()}`;
    const inserted = await db
      .prepare(
        `
        INSERT INTO incidents (id, project_id, title, severity, status, root_cause, affected_service, impact_summary, started_at, responders_json)
        SELECT ?, ?, ?, ?, 'investigating', ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM projects WHERE id = ?)
          AND NOT EXISTS (SELECT 1 FROM incidents WHERE project_id = ? AND title = ?
            AND status IN ('active', 'investigating', 'acknowledged'))
      `
      )
      .run(
        incidentId,
        targetProjectId,
        `Automated: ${rule.name}`,
        rule.severity || 'p2',
        `The ${rule.signal} rule matched during the last ${rule.duration}.`,
        'system-fleet',
        `Automated headless trigger fired. Observed ${actualValue}, matching ${rule.condition} ${rule.threshold}.`,
        new Date().toISOString(),
        JSON.stringify(['Automated SRE Daemon']),
        targetProjectId,
        targetProjectId,
        `Automated: ${rule.name}`
      );
    if (inserted.changes > 0) {
      // Ingest a warning/critical log entry
      await serverStore.ingestLog({
        projectId: targetProjectId,
        level: 'CRITICAL',
        service: 'sentinel-alert-daemon',
        message: `Headless Alert Engine escalated incident [${incidentId}]: ${rule.name}`,
        attributes: {
          ruleId: rule.id,
          actualValue,
          severity: rule.severity,
        },
      });

      // Dispatch Webhooks if configured
      const webhookTargets = [
        process.env.SLACK_WEBHOOK_URL,
        process.env.DISCORD_WEBHOOK_URL,
        process.env.GENERIC_WEBHOOK_URL,
      ].filter(Boolean) as string[];

      for (const targetUrl of webhookTargets) {
        dispatchWebhookAlert(targetUrl, {
          incidentId,
          incidentTitle: `Automated Alert: ${rule.name}`,
          severity: rule.severity,
          service: 'system-fleet',
          project: targetProjectId,
          timestamp: new Date().toISOString(),
          summary: `Observed ${actualValue}, matching ${rule.condition} ${rule.threshold}. Headless daemon automatically escalated incident.`,
          dashboardUrl: sentinelConfig.server.dashboardUrl,
        }).catch(() => {});
      }
    }
  }

  /**
   * Start headless daemon loop (Probe runner every 30s + Alert evaluator + Retention pruning every 24h)
   */
  public startDaemon(runImmediately = false) {
    if (this.isRunning) return;
    this.isRunning = true;

    if (runImmediately) {
      this.executeSyntheticProbes().catch(() => {});
      this.evaluateAlertRules().catch(() => {});
      serverStore.pruneOldData().catch(() => {});
      serverStore.pruneStaleServerNodes().catch(() => {});
    }

    // Periodic probe & alert loop every 30 seconds
    this.timer = setInterval(async () => {
      try {
        await this.executeSyntheticProbes();
        await this.evaluateAlertRules();
      } catch (err) {
        console.error('[AlertEngine] Daemon cycle error:', err);
      }
    }, 30000);
    if (typeof this.timer?.unref === 'function') {
      this.timer.unref();
    }

    // Periodic 24-hour retention pruning
    this.pruneTimer = setInterval(
      async () => {
        try {
          await serverStore.pruneOldData();
          await serverStore.pruneStaleServerNodes();
        } catch (err) {
          console.error('[AlertEngine] Pruning cycle error:', err);
        }
      },
      24 * 60 * 60 * 1000
    );
    if (typeof this.pruneTimer?.unref === 'function') {
      this.pruneTimer.unref();
    }
  }

  public stopDaemon() {
    if (this.timer) clearInterval(this.timer);
    if (this.pruneTimer) clearInterval(this.pruneTimer);
    this.isRunning = false;
  }
}

export const alertEngine = AlertEngine.getInstance();

// Automatically start daemon in Node.js server runtime (exclude build phase)
declare global {
  var __sentinel_daemon_started: boolean | undefined;
}

const isBuild =
  process.env.NEXT_PHASE === 'phase-production-build' ||
  process.env.npm_lifecycle_event === 'build';
const isTest =
  process.env.NODE_ENV === 'test' ||
  process.env.npm_lifecycle_event === 'test' ||
  process.argv.some((a) => a.includes('test'));

if (!globalThis.__sentinel_daemon_started && typeof window === 'undefined' && !isBuild && !isTest) {
  globalThis.__sentinel_daemon_started = true;
  // Delay daemon loop start by 5 seconds so server is fully listening and Render health checks succeed cleanly
  const startupTimer = setTimeout(() => {
    alertEngine.startDaemon(false);
  }, 5000);
  if (typeof startupTimer.unref === 'function') {
    startupTimer.unref();
  }
}
