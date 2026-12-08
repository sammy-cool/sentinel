import { serverStore } from './serverStore';
import { db } from './db';
import { dispatchWebhookAlert } from './webhookDispatcher';
import { ALERT_DEFAULTS } from '@/constants';
import { sentinelConfig } from '@/config';
import { validateOutboundHttpUrl } from './outboundUrlPolicy';

export interface AlertEvaluationResult {
  ruleId: string;
  ruleName: string;
  triggered: boolean;
  actualValue: number;
  threshold: number;
  message: string;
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
    const probes = (await serverStore.getSyntheticProbes()).filter(
      (p) => (p as any).enabled !== false
    );
    if (probes.length === 0) return 0;

    await Promise.allSettled(
      probes.map(async (probe) => {
        const targetUrl = (probe as any).url || 'http://localhost:3000/api/v1/health';
        const start = Date.now();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), ALERT_DEFAULTS.probeTimeoutMs);
        try {
          const validatedTarget = await validateOutboundHttpUrl(targetUrl);
          const res = await fetch(validatedTarget, {
            redirect: 'error',
            signal: controller.signal,
          });
          const latency = Date.now() - start;
          const status = res.ok ? 'operational' : 'degraded';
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

  /**
   * Evaluate all active alert rules against live SQLite telemetry metrics
   */
  public async evaluateAlertRules(): Promise<AlertEvaluationResult[]> {
    const rules = await serverStore.getAlertRules();
    const results: AlertEvaluationResult[] = [];

    // Query recent window stats from SQLite
    const recentErrorsCount =
      (
        (await db
          .prepare(
            `
        SELECT COUNT(*) as count 
        FROM telemetry_errors 
        WHERE status = 'open' 
          AND last_seen > datetime('now', '-15 minutes')
      `
          )
          .get()) as { count: number }
      )?.count || 0;

    const avgSpanLatency =
      (
        (await db
          .prepare(
            `
        SELECT AVG(duration_ms) as avg_lat 
        FROM telemetry_spans 
        WHERE created_at > datetime('now', '-15 minutes')
      `
          )
          .get()) as { avg_lat: number | null }
      )?.avg_lat || 45;

    for (const rule of rules) {
      if (!rule.enabled) continue;

      let actualValue = 0;
      let triggered = false;
      const parsedThreshold = parseFloat(rule.threshold);
      const numThreshold = Number.isNaN(parsedThreshold) ? 100 : parsedThreshold;

      if (
        rule.signal.toLowerCase().includes('latency') ||
        rule.signal.toLowerCase().includes('p99')
      ) {
        actualValue = Math.round(avgSpanLatency);
        triggered = actualValue > numThreshold;
      } else if (
        rule.signal.toLowerCase().includes('error') ||
        rule.signal.toLowerCase().includes('5xx')
      ) {
        actualValue = recentErrorsCount;
        triggered = actualValue > numThreshold;
      }

      const res: AlertEvaluationResult = {
        ruleId: rule.id,
        ruleName: rule.name,
        triggered,
        actualValue,
        threshold: numThreshold,
        message: triggered
          ? `Alert triggered: ${rule.name}. Current value ${actualValue} exceeded threshold ${numThreshold}`
          : `Normal: ${rule.name}. Value ${actualValue} within threshold ${numThreshold}`,
      };

      if (triggered) {
        await this.handleAlertTrigger(rule, actualValue);
      }

      results.push(res);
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
  private async handleAlertTrigger(rule: any, actualValue: number) {
    const ruleKey = rule.id || rule.name;
    const cooldown = this.checkAlertCooldown(ruleKey, ALERT_DEFAULTS.cooldownMs);
    if (cooldown.suppressed) {
      return; // Suppress alert flap storm: rule recently fired within cooldown window
    }

    const existing = (await db
      .prepare(
        `
      SELECT id FROM incidents 
      WHERE title LIKE ? AND status IN ('active', 'investigating', 'acknowledged')
    `
      )
      .get(`%${rule.name}%`)) as { id: string } | undefined;

    if (!existing) {
      const incidentId = `inc-${Date.now()}`;
      const targetProjectId =
        rule.projectId || rule.project_id || (await serverStore.getFirstProjectId());

      await db
        .prepare(
          `
        INSERT INTO incidents (id, project_id, title, severity, status, root_cause, affected_service, impact_summary, started_at, responders_json)
        VALUES (?, ?, ?, ?, 'investigating', ?, ?, ?, ?, ?)
      `
        )
        .run(
          incidentId,
          targetProjectId,
          `Automated: ${rule.name}`,
          rule.severity || 'p2',
          `Headless alert evaluation detected sustained anomalous signal (${rule.signal}) matching rule conditions.`,
          'system-fleet',
          `Automated headless trigger fired. Threshold ${rule.threshold} exceeded with value ${actualValue}.`,
          new Date().toISOString(),
          JSON.stringify(['Automated SRE Daemon'])
        );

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
          severity: rule.severity === 'p0' || rule.severity === 'p1' ? 'critical' : 'warning',
          service: 'system-fleet',
          project: targetProjectId,
          timestamp: new Date().toISOString(),
          summary: `Threshold ${rule.threshold} exceeded with value ${actualValue}. Headless daemon automatically escalated incident.`,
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
      serverStore.pruneOldData(30).catch(() => {});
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
          await serverStore.pruneOldData(30);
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
