import db from './db';
import { LogEntry, ErrorEvent, WebVitalMetric, Project, ServerFleetNode } from '@/types';

class TelemetryStore {
  private static instance: TelemetryStore;

  private constructor() {}

  public static getInstance(): TelemetryStore {
    if (!TelemetryStore.instance) {
      TelemetryStore.instance = new TelemetryStore();
    }
    return TelemetryStore.instance;
  }

  // Validate Project Key from Database
  public validateKey(projectId: string, key?: string | null): boolean {
    if (!key) return false;
    const cleanKey = key.replace(/^Bearer\s+/i, '').trim();
    const row = db.prepare('SELECT id FROM projects WHERE id = ? AND ingestion_key = ?').get(projectId, cleanKey);
    return !!row;
  }

  // Get Projects
  public getProjects(): Project[] {
    const rows = db.prepare('SELECT * FROM projects ORDER BY created_at DESC').all() as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      platform: r.platform,
      environment: r.environment,
      status: r.status,
      uptime: r.uptime,
      requestRate: 840,
      p95Latency: 142,
      errorRate: 0.04,
      ingestionKey: r.ingestion_key,
      domain: r.domain,
      lastActive: 'Just now',
    }));
  }

  // Insert Log Entry
  public addLog(log: {
    projectId: string;
    level: string;
    service: string;
    message: string;
    traceId?: string;
    spanId?: string;
    attributes?: Record<string, any>;
  }): LogEntry {
    const id = `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const timestamp = new Date().toISOString().substring(11, 23);
    const sanitizedMsg = this.sanitizePii(log.message);

    db.prepare(`
      INSERT INTO telemetry_logs (id, project_id, timestamp, level, service, message, trace_id, span_id, attributes_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      log.projectId,
      timestamp,
      log.level.toUpperCase(),
      log.service,
      sanitizedMsg,
      log.traceId || null,
      log.spanId || null,
      JSON.stringify(log.attributes || {})
    );

    return {
      id,
      timestamp,
      level: log.level as any,
      service: log.service,
      message: sanitizedMsg,
      traceId: log.traceId,
      spanId: log.spanId,
      attributes: log.attributes || {},
    };
  }

  // Query Recent Logs
  public getLogs(limit = 200, projectId?: string, service?: string): LogEntry[] {
    let rows: any[];
    if (projectId && projectId !== 'all' && service && service !== 'ALL') {
      rows = db.prepare('SELECT * FROM telemetry_logs WHERE project_id = ? AND service = ? ORDER BY created_at DESC LIMIT ?').all(projectId, service, limit);
    } else if (projectId && projectId !== 'all') {
      rows = db.prepare('SELECT * FROM telemetry_logs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?').all(projectId, limit);
    } else if (service && service !== 'ALL') {
      rows = db.prepare('SELECT * FROM telemetry_logs WHERE service = ? ORDER BY created_at DESC LIMIT ?').all(service, limit);
    } else {
      rows = db.prepare('SELECT * FROM telemetry_logs ORDER BY created_at DESC LIMIT ?').all(limit);
    }

    return rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      level: r.level as any,
      service: r.service,
      message: r.message,
      traceId: r.trace_id,
      spanId: r.span_id,
      attributes: r.attributes_json ? JSON.parse(r.attributes_json) : {},
    }));
  }

  // Insert or Increment Error
  public addError(err: {
    projectId: string;
    type: string;
    message: string;
    stack?: string;
    file?: string;
    line?: number;
    col?: number;
    service: string;
    environment?: string;
  }): ErrorEvent {
    const existing = db.prepare(`
      SELECT * FROM telemetry_errors WHERE project_id = ? AND type = ? AND service = ?
    `).get(err.projectId, err.type, err.service) as any;

    if (existing) {
      db.prepare(`
        UPDATE telemetry_errors 
        SET occurrences = occurrences + 1, last_seen = 'Just now', status = 'open'
        WHERE id = ?
      `).run(existing.id);

      return {
        id: existing.id,
        type: existing.type,
        message: existing.message,
        stackTrace: existing.stack || '',
        file: existing.file,
        line: existing.line,
        col: existing.col,
        service: existing.service,
        occurrences: existing.occurrences + 1,
        affectedUsers: existing.affected_users,
        firstSeen: existing.first_seen,
        lastSeen: 'Just now',
        status: 'open',
        environment: existing.environment as any,
      };
    }

    const id = `err-${Date.now()}`;
    const sanitizedMsg = this.sanitizePii(err.message);

    db.prepare(`
      INSERT INTO telemetry_errors (id, project_id, type, message, stack, file, line, col, service, occurrences, affected_users, first_seen, last_seen, status, environment)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 'Just now', 'Just now', 'open', ?)
    `).run(
      id,
      err.projectId,
      err.type,
      sanitizedMsg,
      err.stack || '',
      err.file || 'unknown.js',
      err.line || 1,
      err.col || 1,
      err.service,
      err.environment || 'production'
    );

    return {
      id,
      type: err.type,
      message: sanitizedMsg,
      stackTrace: err.stack || '',
      file: err.file || 'unknown.js',
      line: err.line || 1,
      col: err.col || 1,
      service: err.service,
      occurrences: 1,
      affectedUsers: 1,
      firstSeen: 'Just now',
      lastSeen: 'Just now',
      status: 'open',
      environment: (err.environment as any) || 'production',
    };
  }

  // Get Errors
  public getErrors(projectId?: string): ErrorEvent[] {
    let rows: any[];
    if (projectId && projectId !== 'all') {
      rows = db.prepare('SELECT * FROM telemetry_errors WHERE project_id = ? ORDER BY last_seen DESC').all(projectId);
    } else {
      rows = db.prepare('SELECT * FROM telemetry_errors ORDER BY last_seen DESC').all();
    }

    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      message: r.message,
      stackTrace: r.stack || '',
      file: r.file,
      line: r.line,
      col: r.col,
      service: r.service,
      occurrences: r.occurrences,
      affectedUsers: r.affected_users,
      firstSeen: r.first_seen,
      lastSeen: r.last_seen,
      status: r.status as any,
      environment: r.environment as any,
    }));
  }

  // Record / Update Web Vital
  public recordVital(projectId: string, name: string, value: number, service: string) {
    const status =
      name === 'LCP'
        ? value <= 2.5 ? 'good' : value <= 4.0 ? 'needs-improvement' : 'poor'
        : name === 'INP'
        ? value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor'
        : value <= 0.1 ? 'good' : 'poor';

    const id = `vit-${Date.now()}`;
    db.prepare(`
      INSERT INTO telemetry_vitals (id, project_id, name, value, status, service)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, projectId, name, value, status, service);
  }

  // Get aggregated Web Vitals
  public getWebVitals(projectId?: string): WebVitalMetric[] {
    const base: WebVitalMetric[] = [
      { name: 'LCP', value: 1.24, unit: 's', target: '< 2.5s', status: 'good', description: 'Largest Contentful Paint measures perceived load speed.' },
      { name: 'INP', value: 48, unit: 'ms', target: '< 200ms', status: 'good', description: 'Interaction to Next Paint measures page responsiveness.' },
      { name: 'CLS', value: 0.012, unit: '', target: '< 0.1', status: 'good', description: 'Cumulative Layout Shift measures visual stability.' },
      { name: 'FCP', value: 0.62, unit: 's', target: '< 1.8s', status: 'good', description: 'First Contentful Paint measures initial render time.' },
      { name: 'TTFB', value: 78, unit: 'ms', target: '< 800ms', status: 'good', description: 'Time to First Byte measures server response time.' },
    ];

    try {
      const rows =
        projectId && projectId !== 'all'
          ? (db.prepare('SELECT name, AVG(value) as avg_val FROM telemetry_vitals WHERE project_id = ? GROUP BY name').all(projectId) as any[])
          : (db.prepare('SELECT name, AVG(value) as avg_val FROM telemetry_vitals GROUP BY name').all() as any[]);

      if (rows && rows.length > 0) {
        return base.map((item) => {
          const match = rows.find((r) => r.name === item.name);
          if (match && match.avg_val !== null) {
            const val = parseFloat(match.avg_val.toFixed(item.name === 'CLS' ? 3 : 2));
            const status: 'good' | 'needs-improvement' | 'poor' =
              item.name === 'LCP'
                ? val <= 2.5 ? 'good' : val <= 4.0 ? 'needs-improvement' : 'poor'
                : item.name === 'INP'
                ? val <= 200 ? 'good' : val <= 500 ? 'needs-improvement' : 'poor'
                : val <= 0.1 ? 'good' : 'poor';
            return { ...item, value: val, status };
          }
          return item;
        });
      }
    } catch (_) {}

    return base;
  }

  // Record Server Node Heartbeat Telemetry
  public recordServerNode(node: {
    id: string;
    projectId: string;
    name: string;
    role: string;
    cpuPercent: number;
    ramPercent: number;
    heapUsedMb: number;
    heapTotalMb: number;
    eventLoopLagMs: number;
    diskUsagePercent: number;
    networkThroughputMb: number;
    uptimeHours: number;
    status: string;
  }) {
    db.prepare(`
      INSERT INTO server_nodes (id, project_id, name, role, cpu_percent, ram_percent, heap_used_mb, heap_total_mb, event_loop_lag_ms, disk_usage_percent, network_throughput_mb, uptime_hours, status, last_heartbeat)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        cpu_percent = excluded.cpu_percent,
        ram_percent = excluded.ram_percent,
        heap_used_mb = excluded.heap_used_mb,
        heap_total_mb = excluded.heap_total_mb,
        event_loop_lag_ms = excluded.event_loop_lag_ms,
        network_throughput_mb = excluded.network_throughput_mb,
        uptime_hours = excluded.uptime_hours,
        status = excluded.status,
        last_heartbeat = CURRENT_TIMESTAMP
    `).run(
      node.id,
      node.projectId,
      node.name,
      node.role,
      node.cpuPercent,
      node.ramPercent,
      node.heapUsedMb,
      node.heapTotalMb,
      node.eventLoopLagMs,
      node.diskUsagePercent,
      node.networkThroughputMb,
      node.uptimeHours,
      node.status
    );
  }

  // Get Server Nodes
  public getServerNodes(): ServerFleetNode[] {
    // Auto-prune stale external nodes inactive for > 5 minutes (except seed mock nodes)
    try {
      db.prepare(`
        DELETE FROM server_nodes 
        WHERE id NOT LIKE 'node-api-%' 
          AND id NOT LIKE 'node-worker-%' 
          AND last_heartbeat < datetime('now', '-5 minutes')
      `).run();
    } catch (_) {}

    // Deduplicate by name, keeping the freshest heartbeat
    const rows = db.prepare(`
      SELECT * FROM server_nodes 
      WHERE id IN (
        SELECT id FROM (
          SELECT id, ROW_NUMBER() OVER (PARTITION BY name ORDER BY last_heartbeat DESC) as rn 
          FROM server_nodes
        ) WHERE rn = 1
      )
      ORDER BY name ASC
    `).all() as any[];

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      cpuPercent: r.cpu_percent,
      ramPercent: r.ram_percent,
      heapUsedMb: r.heap_used_mb,
      heapTotalMb: r.heap_total_mb,
      eventLoopLagMs: r.event_loop_lag_ms,
      diskUsagePercent: r.disk_usage_percent,
      networkThroughputMb: r.network_throughput_mb,
      uptimeHours: r.uptime_hours,
      status: r.status as any,
    }));
  }

  // Get Aggregated Stats
  public getStats() {
    const totalLogs = db.prepare('SELECT COUNT(*) as count FROM telemetry_logs').get() as { count: number };
    const totalErrors = db.prepare("SELECT COUNT(*) as count FROM telemetry_errors WHERE status = 'open'").get() as { count: number };
    return {
      totalLogs: totalLogs.count,
      totalErrors: totalErrors.count,
    };
  }

  private sanitizePii(text: string): string {
    if (!text) return '';
    return text
      .replace(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g, '[REDACTED_EMAIL]')
      .replace(/\b(?:\d{4}[ -]?){3}\d{4}\b/g, '[REDACTED_CC]')
      .replace(/Bearer\s+[A-Za-z0-9-_=]+/gi, 'Bearer [REDACTED_TOKEN]');
  }
}

export const serverStore = TelemetryStore.getInstance();
