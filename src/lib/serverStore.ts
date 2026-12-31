import { IngestionNotPersistedError } from './ingestionPersistence';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, getRawDbClient, ensureDbInitialized, isTursoActive } from './db';
import {
  LogEntry,
  ErrorEvent,
  WebVitalMetric,
  Project,
  ServerFleetNode,
  TraceSpan,
  Incident,
  AlertRule,
  TeamMember,
  SyntheticProbe,
  AuditLogEntry,
  RateLimitStatus,
  MetricPoint,
  DatabaseBackup,
} from '@/types';
import { RATE_LIMIT_DEFAULTS } from '@/constants';

interface VitalThreshold {
  good: number;
  needsImprovement: number;
}

const VITAL_THRESHOLDS: Record<string, VitalThreshold> = {
  LCP: { good: 2.5, needsImprovement: 4.0 },
  INP: { good: 200, needsImprovement: 500 },
  CLS: { good: 0.1, needsImprovement: 0.25 },
  FCP: { good: 1.8, needsImprovement: 3.0 },
  TTFB: { good: 800, needsImprovement: 1800 },
  FID: { good: 100, needsImprovement: 300 },
};

/**
 * Classify a Web Vital metric value into a performance tier per Google Core Web Vitals thresholds.
 * @see https://web.dev/articles/vitals
 */
function classifyVitalStatus(name: string, value: number): 'good' | 'needs-improvement' | 'poor' {
  const metric = name.toUpperCase();
  const threshold = VITAL_THRESHOLDS[metric];
  if (!threshold) {
    return value <= 0.1 ? 'good' : 'poor';
  }
  if (value <= threshold.good) {
    return 'good';
  }
  if (value <= threshold.needsImprovement) {
    return 'needs-improvement';
  }
  return 'poor';
}

/**
 * Parse a raw SQLite span row into a structured TraceSpan node.
 */
function parseSpanRow(s: any): TraceSpan {
  let tags: Record<string, string> = {};
  try {
    tags = JSON.parse(s.tags_json || '{}');
  } catch (_) {}

  return {
    id: s.id,
    name: s.name,
    service: s.service,
    durationMs: s.duration_ms,
    startOffsetMs: s.start_offset_ms,
    status: s.status as 'ok' | 'error',
    tags,
    children: [],
  };
}

/**
 * Build a tree of TraceSpan nodes from flat span rows, linking children to parents.
 */
function buildSpanTree(spans: any[], spanMap: Map<string, TraceSpan>): TraceSpan {
  let rootSpan: TraceSpan | null = null;
  for (const s of spans) {
    const spanObj = spanMap.get(s.id)!;
    if (s.parent_id && spanMap.has(s.parent_id)) {
      spanMap.get(s.parent_id)!.children!.push(spanObj);
    } else if (!rootSpan) {
      rootSpan = spanObj;
    } else {
      rootSpan.children!.push(spanObj);
    }
  }
  return rootSpan || Array.from(spanMap.values())[0];
}

class TelemetryStore {
  private static instance: TelemetryStore;
  private rateLimitWindows: Map<string, { count: number; resetAt: number }> = new Map();
  private insertSpanStmt: any = null;
  private insertLogStmt: any = null;

  private constructor() {}

  public static getInstance(): TelemetryStore {
    if (!TelemetryStore.instance) {
      TelemetryStore.instance = new TelemetryStore();
    }
    return TelemetryStore.instance;
  }

  private getInsertSpanStmt() {
    if (!this.insertSpanStmt) {
      this.insertSpanStmt = db.prepare(`
        INSERT INTO telemetry_spans (id, project_id, trace_id, parent_id, name, service, duration_ms, start_offset_ms, status, tags_json)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = ? AND status = 'paused')
        ON CONFLICT(project_id, trace_id, id) DO UPDATE SET
          duration_ms = excluded.duration_ms,
          status = excluded.status,
          tags_json = excluded.tags_json
      `);
    }
    return this.insertSpanStmt;
  }

  private getInsertLogStmt() {
    if (!this.insertLogStmt) {
      this.insertLogStmt = db.prepare(`
        INSERT INTO telemetry_logs (id, project_id, timestamp, level, service, message, trace_id, span_id, attributes_json)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = ? AND status = 'paused')
      `);
    }
    return this.insertLogStmt;
  }

  /**
   * Sliding-window rate limiter per ingestion key / client identifier
   */
  public checkRateLimit(
    key: string,
    limit: number = RATE_LIMIT_DEFAULTS.maxRequests,
    windowMs: number = RATE_LIMIT_DEFAULTS.windowMs
  ): RateLimitStatus {
    const now = Date.now();
    const cleanKey = (key || 'anonymous').replace(/^Bearer\s+/i, '').trim();

    // Prune expired entries periodically to prevent memory bloating
    if (this.rateLimitWindows.size > RATE_LIMIT_DEFAULTS.maxTrackedKeys) {
      this.rateLimitWindows.forEach((v, k) => {
        if (now > v.resetAt) {
          this.rateLimitWindows.delete(k);
        }
      });
    }

    const current = this.rateLimitWindows.get(cleanKey);
    if (!current || now > current.resetAt) {
      const resetAt = now + windowMs;
      this.rateLimitWindows.set(cleanKey, { count: 1, resetAt });
      return { allowed: true, limit, remaining: limit - 1, resetAt };
    }

    current.count += 1;
    const remaining = Math.max(0, limit - current.count);
    const allowed = current.count <= limit;

    return { allowed, limit, remaining, resetAt: current.resetAt };
  }

  // Resolve Project from Ingestion Key directly (supports primary & secondary grace-period keys)
  public async resolveProjectByKey(key?: string | null): Promise<Project | null> {
    if (!key) return null;
    const cleanKey = key.replace(/^Bearer\s+/i, '').trim();
    try {
      const row = (await db
        .prepare('SELECT * FROM projects WHERE ingestion_key = ? OR secondary_key = ?')
        .get(cleanKey, cleanKey)) as any;
      if (!row || row.status === 'paused') return null;
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        platform: row.platform,
        environment: row.environment,
        status: row.status,
        uptime: row.uptime,
        requestRate: 0,
        p95Latency: 0,
        errorRate: 0,
        ingestionKey: row.ingestion_key,
        domain: row.domain || 'localhost',
        lastActive: 'Active now',
        rotationSchedule: row.rotation_schedule || 'none',
        lastRotatedAt: row.last_rotated_at,
        secondaryKey: row.secondary_key || null,
        autoRotate: Boolean(row.auto_rotate),
      };
    } catch (_) {
      return null;
    }
  }

  // Helper to dynamically get first available project ID
  public async getFirstProjectId(): Promise<string> {
    try {
      const row = (await db
        .prepare('SELECT id FROM projects ORDER BY created_at ASC LIMIT 1')
        .get()) as { id: string } | undefined;
      return row?.id || '';
    } catch (_) {
      return '';
    }
  }

  // Dynamically resolve project name from SQLite state
  public async getProjectName(id?: string): Promise<string> {
    if (!id) return 'General Fleet';
    try {
      const row = (await db.prepare('SELECT name FROM projects WHERE id = ?').get(id)) as
        { name: string } | undefined;
      return row?.name || id;
    } catch (_) {
      return id;
    }
  }

  // Append an administrative audit entry (not a tamper-evident ledger).
  public async recordAuditLog(
    entry: {
      projectId?: string;
      actorName: string;
      actorEmail: string;
      actorRole: string;
      action: string;
      targetType: string;
      targetId: string;
      details: string;
      ipAddress?: string;
    },
    requirePersistence = false
  ): Promise<AuditLogEntry> {
    const id = `aud-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    try {
      await db
        .prepare(
          `
        INSERT INTO audit_logs (id, project_id, actor_name, actor_email, actor_role, action, target_type, target_id, details, ip_address, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
        )
        .run(
          id,
          entry.projectId || null,
          entry.actorName,
          entry.actorEmail,
          entry.actorRole,
          entry.action,
          entry.targetType,
          entry.targetId,
          entry.details,
          entry.ipAddress ?? null,
          createdAt
        );
    } catch (e) {
      if (requirePersistence) throw e;
      console.error('[TelemetryStore] Failed to record audit log');
    }

    return {
      id,
      projectId: entry.projectId,
      actorName: entry.actorName,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      details: entry.details,
      ipAddress: entry.ipAddress,
      createdAt,
    };
  }

  // Retrieve administrative audit log entries
  public async getAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
    try {
      const rows = (await db
        .prepare(
          `
        SELECT id, project_id, actor_name, actor_email, actor_role, action, target_type, target_id, details, ip_address, created_at
        FROM audit_logs
        ORDER BY created_at DESC
        LIMIT ?
      `
        )
        .all(safeLimit)) as any[];

      return rows.map((r) => ({
        id: r.id,
        projectId: r.project_id || undefined,
        actorName: r.actor_name,
        actorEmail: r.actor_email,
        actorRole: r.actor_role,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        details: r.details,
        ipAddress: r.ip_address || undefined,
        createdAt: r.created_at,
      }));
    } catch (_) {
      return [];
    }
  }

  // Validate Project Key from Database (supports primary & secondary grace-period keys)
  public async validateKey(projectId: string, key?: string | null): Promise<boolean> {
    if (!key) return false;
    const cleanKey = key.replace(/^Bearer\s+/i, '').trim();
    const row = (await db
      .prepare(
        'SELECT id, status FROM projects WHERE id = ? AND (ingestion_key = ? OR secondary_key = ?)'
      )
      .get(projectId, cleanKey, cleanKey)) as { id: string; status: string } | undefined;
    if (!row) return false;
    if (row.status === 'paused') return false; // Drops telemetry when service is paused
    return true;
  }

  // Rotate Project Ingestion Key with Grace-Period Secondary Key Support
  public async rotateProjectKey(
    projectId: string,
    options?: {
      retainSecondary?: boolean;
      actor?: { name: string; email: string; role: string };
    }
  ): Promise<{
    projectId: string;
    newKey: string;
    previousKey: string;
    secondaryKey: string | null;
  } | null> {
    const row = (await db
      .prepare('SELECT id, environment, ingestion_key, name FROM projects WHERE id = ?')
      .get(projectId)) as
      { id: string; environment: string; ingestion_key: string; name: string } | undefined;

    if (!row) return null;

    const previousKey = row.ingestion_key;
    const newKey = `snt_${row.environment}_${crypto.randomBytes(8).toString('hex')}`;
    const retainSecondary = options?.retainSecondary !== false;
    const secondaryKey = retainSecondary ? previousKey : null;

    await db
      .prepare(
        `UPDATE projects 
       SET ingestion_key = ?, secondary_key = ?, last_rotated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`
      )
      .run(newKey, secondaryKey, projectId);

    await this.recordAuditLog({
      projectId,
      actorName: options?.actor?.name || 'Sentinel system',
      actorEmail: options?.actor?.email ?? '',
      actorRole: options?.actor?.role || 'System',
      action: 'project:rotate_key',
      targetType: 'project',
      targetId: projectId,
      details: `Rotated ingestionKey. Secondary key active: ${retainSecondary ? 'yes' : 'no'}.`,
    });

    return {
      projectId,
      newKey,
      previousKey,
      secondaryKey,
    };
  }

  // Update Automated Key Rotation Schedule Policy
  public async updateProjectRotationPolicy(
    projectId: string,
    policy: {
      rotationSchedule: 'none' | 'daily' | 'weekly' | 'monthly' | '90days';
      autoRotate?: boolean;
      actor?: { name: string; email: string; role: string };
    }
  ): Promise<boolean> {
    const autoRotateInt = policy.autoRotate ? 1 : 0;
    const res = await db
      .prepare(
        `UPDATE projects 
         SET rotation_schedule = ?, auto_rotate = ? 
         WHERE id = ?`
      )
      .run(policy.rotationSchedule, autoRotateInt, projectId);

    if (res.changes > 0) {
      await this.recordAuditLog({
        projectId,
        actorName: policy.actor?.name || 'Sentinel system',
        actorEmail: policy.actor?.email ?? '',
        actorRole: policy.actor?.role || 'System',
        action: 'project:update_rotation_policy',
        targetType: 'project',
        targetId: projectId,
        details: `Configured key rotation policy: ${policy.rotationSchedule}, auto-rotate: ${policy.autoRotate ? 'enabled' : 'disabled'}.`,
      });
      return true;
    }
    return false;
  }

  // Scan and Rotate Overdue Project Ingestion Keys
  public async checkAndRotateDueKeys(actor?: {
    name: string;
    email: string;
    role: string;
  }): Promise<Array<{ projectId: string; newKey: string; schedule: string }>> {
    const projects = (await db
      .prepare(
        `SELECT id, rotation_schedule, last_rotated_at 
         FROM projects 
         WHERE auto_rotate = 1 AND rotation_schedule != 'none'`
      )
      .all()) as Array<{ id: string; rotation_schedule: string; last_rotated_at: string | null }>;

    const now = Date.now();
    const rotated: Array<{ projectId: string; newKey: string; schedule: string }> = [];

    const scheduleIntervals: Record<string, number> = {
      daily: 24 * 3600 * 1000,
      weekly: 7 * 24 * 3600 * 1000,
      monthly: 30 * 24 * 3600 * 1000,
      '90days': 90 * 24 * 3600 * 1000,
    };

    for (const p of projects) {
      const intervalMs = scheduleIntervals[p.rotation_schedule];
      if (!intervalMs) continue;

      const lastRotatedTime = p.last_rotated_at ? new Date(p.last_rotated_at).getTime() : 0;
      if (now - lastRotatedTime >= intervalMs) {
        const result = await this.rotateProjectKey(p.id, {
          retainSecondary: true,
          actor: actor ?? { name: 'Key rotation policy', email: '', role: 'System' },
        });
        if (result) {
          rotated.push({
            projectId: p.id,
            newKey: result.newKey,
            schedule: p.rotation_schedule,
          });
        }
      }
    }

    return rotated;
  }

  private pausedCache = new Map<string, { paused: boolean; expiresAt: number }>();

  // Toggle Project Pause / Resume
  public async toggleProjectPause(id: string): Promise<{ id: string; status: string } | null> {
    this.pausedCache.delete(id);
    const row = (await db.prepare('SELECT id, status FROM projects WHERE id = ?').get(id)) as
      { id: string; status: string } | undefined;
    if (!row) return null;
    const nextStatus = row.status === 'paused' ? 'healthy' : 'paused';
    await db.prepare('UPDATE projects SET status = ? WHERE id = ?').run(nextStatus, id);
    this.pausedCache.set(id, { paused: nextStatus === 'paused', expiresAt: Date.now() + 2000 });
    return { id, status: nextStatus };
  }

  // Check if project is paused (cached with 2s TTL for high-velocity telemetry bursts)
  public async isProjectPaused(id?: string): Promise<boolean> {
    if (!id) return false;
    const now = Date.now();
    const cached = this.pausedCache.get(id);
    if (cached && now < cached.expiresAt) {
      return cached.paused;
    }
    try {
      const row = (await db.prepare('SELECT status FROM projects WHERE id = ?').get(id)) as
        { status: string } | undefined;
      const paused = row?.status === 'paused';
      this.pausedCache.set(id, { paused, expiresAt: now + 2000 });
      return paused;
    } catch (_) {
      return false;
    }
  }

  // Delete Project & associated telemetry permanently with atomic ACID rollback
  public async deleteProject(id: string): Promise<boolean> {
    const res = await db.execute('DELETE FROM projects WHERE id = ?', id);
    this.pausedCache.delete(id);
    return res.changes > 0;
  }

  // Add Project
  public async addProject(p: {
    id?: string;
    name: string;
    platform: Project['platform'];
    environment: Project['environment'];
    ingestionKey?: string;
    rotationSchedule?: Project['rotationSchedule'];
    autoRotate?: boolean;
  }): Promise<Project> {
    const baseSlug =
      p.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'project';
    const existing = (await db.prepare('SELECT id FROM projects WHERE slug = ?').get(baseSlug)) as
      { id: string } | undefined;
    const slug = existing ? `${baseSlug}-${crypto.randomBytes(3).toString('hex')}` : baseSlug;
    const id = p.id || `proj-${crypto.randomUUID()}`;
    const ingestionKey =
      p.ingestionKey || `snt_${p.environment}_${crypto.randomBytes(8).toString('hex')}`;
    const domain = `${slug}.internal`;
    const schedule = p.rotationSchedule || 'none';
    const autoRot = p.autoRotate ? 1 : 0;

    await db
      .prepare(
        `
      INSERT INTO projects (id, name, slug, platform, environment, status, uptime, ingestion_key, domain, rotation_schedule, auto_rotate, last_rotated_at)
      VALUES (?, ?, ?, ?, ?, 'healthy', 100.0, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `
      )
      .run(id, p.name, slug, p.platform, p.environment, ingestionKey, domain, schedule, autoRot);

    try {
      await this.addLog({
        projectId: id,
        level: 'INFO',
        service: `${slug}-app`,
        message: `Project workspace ${p.name} initialized. Ingestion key minted and ready for telemetry streaming.`,
        attributes: {
          platform: p.platform,
          environment: p.environment,
          initialized: true,
        },
      });
    } catch (_) {}

    return {
      id,
      name: p.name,
      slug,
      platform: p.platform,
      environment: p.environment,
      status: 'healthy',
      uptime: 100.0,
      requestRate: 0,
      p95Latency: 0,
      errorRate: 0,
      ingestionKey,
      domain,
      lastActive: 'Just registered',
      rotationSchedule: schedule,
      lastRotatedAt: new Date().toISOString(),
      secondaryKey: null,
      autoRotate: Boolean(p.autoRotate),
    };
  }

  // Record Trace Span
  public async recordSpan(
    span: {
      id?: string;
      projectId: string;
      traceId?: string;
      parentId?: string | null;
      name: string;
      service: string;
      durationMs: number;
      startOffsetMs?: number;
      status?: 'ok' | 'error';
      tags?: Record<string, string>;
    },
    requirePersistence = false
  ): Promise<string> {
    const spanId = span.id || `sp_${crypto.randomBytes(4).toString('hex')}`;
    const traceId = span.traceId || `tr_${crypto.randomBytes(6).toString('hex')}`;
    if (await this.isProjectPaused(span.projectId)) {
      if (requirePersistence) throw new IngestionNotPersistedError();
      return spanId;
    }
    const persisted = await this.getInsertSpanStmt().run(
      spanId,
      span.projectId,
      traceId,
      span.parentId || null,
      span.name,
      span.service,
      span.durationMs,
      span.startOffsetMs || 0,
      span.status || 'ok',
      JSON.stringify(this.scrubAttributes(span.tags || {})),
      span.projectId
    );
    if (requirePersistence && !persisted.changes) throw new IngestionNotPersistedError();
    return spanId;
  }

  // Get Traces (Grouped and Tree-Structured)
  public async getTraces(limit = 10, projectId?: string) {
    await this.seedInitialSpansIfEmpty();
    const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 200));

    const query =
      projectId && projectId !== 'all'
        ? db.prepare(
            'SELECT project_id, trace_id FROM telemetry_spans WHERE project_id = ? GROUP BY project_id, trace_id ORDER BY MAX(created_at) DESC, MAX(rowid) DESC LIMIT ?'
          )
        : db.prepare(
            'SELECT project_id, trace_id FROM telemetry_spans GROUP BY project_id, trace_id ORDER BY MAX(created_at) DESC, MAX(rowid) DESC LIMIT ?'
          );

    const traceRows = (await (projectId && projectId !== 'all'
      ? query.all(projectId, safeLimit)
      : query.all(safeLimit))) as { trace_id: string; project_id: string }[];

    if (!traceRows || traceRows.length === 0) {
      return [];
    }

    const traces = [];

    for (const { trace_id, project_id } of traceRows) {
      const spans = (await db
        .prepare(
          `
        SELECT * FROM telemetry_spans 
        WHERE project_id = ? AND trace_id = ?
        ORDER BY start_offset_ms ASC, duration_ms DESC
      `
        )
        .all(project_id, trace_id)) as any[];

      if (spans.length === 0) continue;

      const spanMap = new Map<string, TraceSpan>();
      for (const s of spans) {
        spanMap.set(s.id, parseSpanRow(s));
      }

      const rootSpan = buildSpanTree(spans, spanMap);

      const totalDuration = spans.reduce(
        (max, s) => Math.max(max, s.start_offset_ms + s.duration_ms),
        rootSpan.durationMs
      );

      const isError = spans.some((s) => s.status === 'error');
      const service = rootSpan.service;
      const statusText = rootSpan.tags?.['http.status_code'] || (isError ? 'Error' : 'OK');

      traces.push({
        id: trace_id,
        projectId: project_id,
        traceId: trace_id,
        name: rootSpan.name,
        service,
        status: statusText,
        durationMs: Math.round(totalDuration),
        rootSpan,
        isError,
      });
    }

    return traces;
  }

  // Seed default rich traces if empty (local development demo mode only — never in production)
  private async seedInitialSpansIfEmpty() {
    if (process.env.NODE_ENV === 'production' || process.env.SENTINEL_SEED_DEMO_DATA !== 'true') {
      return;
    }
    try {
      const count = ((await db.prepare('SELECT count(*) as c FROM telemetry_spans').get()) as any)
        .c;
      if (count === 0) {
        // Trace 1: Stripe checkout timeout
        await this.recordSpan({
          id: 'sp_chk_root',
          projectId: 'proj-1',
          traceId: 'tr_3c2d1e0f9a8b',
          name: 'POST /api/v1/orders/checkout',
          service: 'order-service',
          durationMs: 5420,
          startOffsetMs: 0,
          status: 'error',
          tags: {
            'http.method': 'POST',
            'http.status_code': '504',
            'http.target': '/api/v1/orders/checkout',
            'client.ip': '203.0.113.195',
          },
        });
        await this.recordSpan({
          id: 'sp_chk_auth',
          projectId: 'proj-1',
          traceId: 'tr_3c2d1e0f9a8b',
          parentId: 'sp_chk_root',
          name: 'express:middleware authenticateJWT',
          service: 'order-service',
          durationMs: 14,
          startOffsetMs: 2,
          status: 'ok',
          tags: { 'auth.jwt_valid': 'true', 'user.id': 'usr_4a8b9c' },
        });
        await this.recordSpan({
          id: 'sp_chk_pg',
          projectId: 'proj-1',
          traceId: 'tr_3c2d1e0f9a8b',
          parentId: 'sp_chk_root',
          name: 'pg:query SELECT balance FROM accounts',
          service: 'order-service',
          durationMs: 38,
          startOffsetMs: 18,
          status: 'ok',
          tags: {
            'db.system': 'postgresql',
            'db.statement': 'SELECT balance FROM accounts WHERE user_id = $1 FOR UPDATE',
          },
        });
        await this.recordSpan({
          id: 'sp_chk_stripe',
          projectId: 'proj-1',
          traceId: 'tr_3c2d1e0f9a8b',
          parentId: 'sp_chk_root',
          name: 'https:POST api.stripe.com/v1/payment_intents',
          service: 'stripe-gateway',
          durationMs: 5000,
          startOffsetMs: 62,
          status: 'error',
          tags: {
            'error.type': 'ETIMEDOUT',
            'peer.service': 'stripe-api',
            'error.message': 'Socket connection timed out after 5000ms',
          },
        });

        // Trace 2: User app /about view
        await this.recordSpan({
          id: 'sp_about_01',
          projectId: 'proj-1',
          traceId: 'tr_8f1a2b3c4d5e',
          name: 'HTTP GET /about',
          service: 'morning-routine-sender',
          durationMs: 42,
          startOffsetMs: 0,
          status: 'ok',
          tags: {
            'http.method': 'GET',
            'http.target': '/about',
            'http.status_code': '200',
            'client.ip': '127.0.0.1',
            user_agent: 'Chrome/157.0.0.0',
          },
        });
        await this.recordSpan({
          id: 'sp_about_02',
          projectId: 'proj-1',
          traceId: 'tr_8f1a2b3c4d5e',
          parentId: 'sp_about_01',
          name: 'express:middleware helmet',
          service: 'morning-routine-sender',
          durationMs: 4,
          startOffsetMs: 1,
          status: 'ok',
          tags: { 'csp.enforced': 'true' },
        });
        await this.recordSpan({
          id: 'sp_about_03',
          projectId: 'proj-1',
          traceId: 'tr_8f1a2b3c4d5e',
          parentId: 'sp_about_01',
          name: 'fs:readFile public/about.html',
          service: 'morning-routine-sender',
          durationMs: 18,
          startOffsetMs: 6,
          status: 'ok',
          tags: { 'file.bytes': '72707' },
        });
      }
    } catch (_) {}
  }

  // Get Projects
  public async getProjects(): Promise<Project[]> {
    // Root spans represent observed requests. Aggregate the last minute in one snapshot.
    const rows = await db.query(`
      WITH requests AS (
        SELECT project_id, duration_ms, status,
               ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY duration_ms) AS position,
               COUNT(*) OVER (PARTITION BY project_id) AS total
        FROM telemetry_spans
        WHERE created_at >= datetime('now','-60 seconds') AND parent_id IS NULL
      ), metrics AS (
        SELECT project_id, COUNT(*) / 60.0 AS requests_per_second,
               MIN(CASE WHEN position * 100 >= total * 95 THEN duration_ms END) AS p95,
               AVG(CASE WHEN status='error' THEN 100.0 ELSE 0 END) AS error_percentage
        FROM requests GROUP BY project_id
      )
      SELECT p.*,m.requests_per_second,m.p95,m.error_percentage
      FROM projects p LEFT JOIN metrics m ON p.id=m.project_id
      ORDER BY p.created_at DESC
    `);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      platform: r.platform,
      environment: r.environment,
      status: r.status,
      uptime: r.uptime,
      requestRate: Number((r.requests_per_second ?? 0).toFixed(2)),
      p95Latency: Math.round(r.p95 ?? 0),
      errorRate: Number((r.error_percentage ?? 0).toFixed(2)),
      ingestionKey: r.ingestion_key,
      domain: r.domain,
      lastActive: r.requests_per_second ? 'Active' : 'No requests in the last minute',
      rotationSchedule: (r.rotation_schedule || 'none') as any,
      lastRotatedAt: r.last_rotated_at || undefined,
      secondaryKey: r.secondary_key || null,
      autoRotate: Boolean(r.auto_rotate),
    }));
  }

  // Insert Log Entry
  public async addLog(
    log: {
      projectId: string;
      level: string;
      service: string;
      message: string;
      traceId?: string;
      spanId?: string;
      attributes?: Record<string, any>;
    },
    requirePersistence = false
  ): Promise<LogEntry> {
    const id = `log-${crypto.randomUUID()}`;
    const timestamp = new Date().toISOString().substring(11, 23);
    const sanitizedMsg = this.sanitizePii(log.message);
    const attributes = this.scrubAttributes(log.attributes || {});

    if (await this.isProjectPaused(log.projectId)) {
      if (requirePersistence) throw new IngestionNotPersistedError();
      return {
        id,
        timestamp,
        level: log.level as any,
        service: log.service,
        message: 'Ingestion suspended: Project is paused',
        attributes: {},
      };
    }

    const persisted = await this.getInsertLogStmt().run(
      id,
      log.projectId,
      timestamp,
      log.level.toUpperCase(),
      log.service,
      sanitizedMsg,
      log.traceId || null,
      log.spanId || null,
      JSON.stringify(attributes),
      log.projectId
    );
    if (requirePersistence && !persisted.changes) throw new IngestionNotPersistedError();

    return {
      id,
      timestamp,
      level: log.level as any,
      service: log.service,
      message: sanitizedMsg,
      traceId: log.traceId,
      spanId: log.spanId,
      attributes,
    };
  }

  // Query Recent Logs
  public async getLogs(limit = 200, projectId?: string, service?: string): Promise<LogEntry[]> {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 200, 1000));
    let rows: any[];
    if (projectId && projectId !== 'all' && service && service !== 'ALL') {
      rows = (await db
        .prepare(
          'SELECT * FROM telemetry_logs WHERE project_id = ? AND service = ? ORDER BY created_at DESC LIMIT ?'
        )
        .all(projectId, service, safeLimit)) as any[];
    } else if (projectId && projectId !== 'all') {
      rows = (await db
        .prepare(
          'SELECT * FROM telemetry_logs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?'
        )
        .all(projectId, safeLimit)) as any[];
    } else if (service && service !== 'ALL') {
      rows = (await db
        .prepare('SELECT * FROM telemetry_logs WHERE service = ? ORDER BY created_at DESC LIMIT ?')
        .all(service, safeLimit)) as any[];
    } else {
      rows = (await db
        .prepare('SELECT * FROM telemetry_logs ORDER BY created_at DESC LIMIT ?')
        .all(safeLimit)) as any[];
    }

    return rows.map((r) => {
      let attributes: Record<string, any> = {};
      if (r.attributes_json) {
        try {
          attributes = JSON.parse(r.attributes_json);
        } catch (_) {}
      }
      return {
        id: r.id,
        timestamp: r.timestamp,
        level: r.level as any,
        service: r.service,
        message: r.message,
        traceId: r.trace_id,
        spanId: r.span_id,
        attributes,
      };
    });
  }

  // Insert or Increment Error
  public async addError(
    err: {
      projectId: string;
      type: string;
      message: string;
      stack?: string;
      file?: string;
      line?: number;
      col?: number;
      service: string;
      environment?: string;
    },
    requirePersistence = false
  ): Promise<ErrorEvent> {
    if (await this.isProjectPaused(err.projectId)) {
      if (requirePersistence) throw new IngestionNotPersistedError();
      return {
        id: `err-paused`,
        type: err.type,
        message: this.sanitizePii(err.message),
        stackTrace: this.sanitizePii(err.stack || ''),
        file: err.file || 'unknown',
        line: Number(err.line) || 1,
        col: Number(err.col) || 1,
        service: err.service,
        occurrences: 1,
        affectedUsers: 0,
        firstSeen: 'Just now',
        lastSeen: 'Just now',
        status: 'open',
        environment: (err.environment || 'production') as any,
      };
    }

    // Serialize the read/modify/insert decision in one database write batch.
    // Existing duplicates are retained; select one deterministic aggregate row.
    const id = `err-${crypto.randomUUID()}`;
    const sanitizedMsg = this.sanitizePii(err.message);
    const stack = this.sanitizePii(err.stack || '');
    await ensureDbInitialized();
    const [updated, inserted] = await getRawDbClient().batch(
      [
        {
          sql: `UPDATE telemetry_errors
          SET occurrences = occurrences + 1, last_seen = CURRENT_TIMESTAMP, status = 'open'
          WHERE id = (SELECT id FROM telemetry_errors
            WHERE project_id = ? AND type = ? AND service = ?
            ORDER BY created_at ASC, id ASC LIMIT 1)
          AND EXISTS (SELECT 1 FROM projects WHERE id = ? AND status <> 'paused')
          RETURNING *`,
          args: [err.projectId, err.type, err.service, err.projectId],
        },
        {
          sql: `INSERT INTO telemetry_errors
          (id, project_id, type, message, stack, file, line, col, service, occurrences, affected_users, first_seen, last_seen, status, environment)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'open', ?
          WHERE NOT EXISTS (SELECT 1 FROM telemetry_errors WHERE project_id = ? AND type = ? AND service = ?)
          AND NOT EXISTS (SELECT 1 FROM projects WHERE id = ? AND status = 'paused')
          RETURNING *`,
          args: [
            id,
            err.projectId,
            err.type,
            sanitizedMsg,
            stack,
            err.file || 'unknown.js',
            err.line || 1,
            err.col || 1,
            err.service,
            err.environment || 'production',
            err.projectId,
            err.type,
            err.service,
            err.projectId,
          ],
        },
      ],
      'write'
    );
    const row = (updated.rows[0] || inserted.rows[0]) as any;
    if (!row) {
      if (requirePersistence) throw new IngestionNotPersistedError();
      throw new Error('Telemetry project does not exist or is paused');
    }
    return {
      id: row.id,
      type: row.type,
      message: row.message,
      stackTrace: row.stack || '',
      file: row.file,
      line: row.line,
      col: row.col,
      service: row.service,
      occurrences: row.occurrences,
      affectedUsers: row.affected_users,
      firstSeen: inserted.rows.length ? 'Just now' : row.first_seen,
      lastSeen: 'Just now',
      status: 'open',
      environment: row.environment as any,
    };
  }

  // Get Errors
  public async getErrors(projectId?: string): Promise<ErrorEvent[]> {
    let rows: any[];
    if (projectId && projectId !== 'all') {
      rows = (await db
        .prepare('SELECT * FROM telemetry_errors WHERE project_id = ? ORDER BY last_seen DESC')
        .all(projectId)) as any[];
    } else {
      rows = (await db
        .prepare('SELECT * FROM telemetry_errors ORDER BY last_seen DESC')
        .all()) as any[];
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

  // Update Error status in SQLite (open, investigating, resolved, ignored)
  public async updateErrorStatus(
    id: string,
    status: 'open' | 'investigating' | 'resolved' | 'ignored'
  ): Promise<boolean> {
    try {
      const res = await db
        .prepare('UPDATE telemetry_errors SET status = ? WHERE id = ?')
        .run(status, id);
      return res.changes > 0;
    } catch (_) {
      return false;
    }
  }

  // Record / Update Web Vital
  public async recordVital(
    projectId: string,
    name: string,
    value: number,
    service: string,
    requirePersistence = false
  ) {
    if (await this.isProjectPaused(projectId)) {
      if (requirePersistence) throw new IngestionNotPersistedError();
      return;
    }
    const status = classifyVitalStatus(name, value);

    const id = `vit-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const persisted = await db
      .prepare(
        `
      INSERT INTO telemetry_vitals (id, project_id, name, value, status, service)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = ? AND status = 'paused')
    `
      )
      .run(id, projectId, name, value, status, service, projectId);
    if (requirePersistence && !persisted.changes) throw new IngestionNotPersistedError();
  }

  // Get aggregated Web Vitals
  public async getWebVitals(projectId?: string): Promise<WebVitalMetric[]> {
    const base: WebVitalMetric[] = [
      {
        name: 'LCP',
        value: 1.24,
        unit: 's',
        target: '< 2.5s',
        status: 'good',
        description: 'Largest Contentful Paint measures perceived load speed.',
      },
      {
        name: 'INP',
        value: 48,
        unit: 'ms',
        target: '< 200ms',
        status: 'good',
        description: 'Interaction to Next Paint measures page responsiveness.',
      },
      {
        name: 'CLS',
        value: 0.012,
        unit: '',
        target: '< 0.1',
        status: 'good',
        description: 'Cumulative Layout Shift measures visual stability.',
      },
      {
        name: 'FCP',
        value: 0.62,
        unit: 's',
        target: '< 1.8s',
        status: 'good',
        description: 'First Contentful Paint measures initial render time.',
      },
      {
        name: 'TTFB',
        value: 78,
        unit: 'ms',
        target: '< 800ms',
        status: 'good',
        description: 'Time to First Byte measures server response time.',
      },
    ];

    try {
      const rows =
        projectId && projectId !== 'all'
          ? ((await db
              .prepare(
                'SELECT name, AVG(value) as avg_val FROM telemetry_vitals WHERE project_id = ? GROUP BY name'
              )
              .all(projectId)) as any[])
          : ((await db
              .prepare('SELECT name, AVG(value) as avg_val FROM telemetry_vitals GROUP BY name')
              .all()) as any[]);

      if (rows && rows.length > 0) {
        return rows.map((r) => {
          const template = base.find((b) => b.name === r.name) || {
            name: r.name,
            unit: '',
            target: '',
            description: `${r.name} Core Web Vital`,
          };
          const val = parseFloat(Number(r.avg_val).toFixed(r.name === 'CLS' ? 3 : 2));
          const status = classifyVitalStatus(r.name, val);
          return {
            name: r.name,
            value: val,
            unit: template.unit,
            target: template.target,
            status,
            description: template.description,
          };
        });
      }
    } catch (_) {}

    return [];
  }

  // Record Server Node Heartbeat Telemetry
  public async recordServerNode(
    node: {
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
    },
    requirePersistence = false
  ) {
    const persisted = await db
      .prepare(
        `
      INSERT INTO server_nodes (id, project_id, name, role, cpu_percent, ram_percent, heap_used_mb, heap_total_mb, event_loop_lag_ms, disk_usage_percent, network_throughput_mb, uptime_hours, status, last_heartbeat)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
      WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = ? AND status = 'paused')
      ON CONFLICT(project_id, id) DO UPDATE SET
        cpu_percent = excluded.cpu_percent,
        ram_percent = excluded.ram_percent,
        heap_used_mb = excluded.heap_used_mb,
        heap_total_mb = excluded.heap_total_mb,
        event_loop_lag_ms = excluded.event_loop_lag_ms,
        disk_usage_percent = excluded.disk_usage_percent,
        network_throughput_mb = excluded.network_throughput_mb,
        uptime_hours = excluded.uptime_hours,
        status = excluded.status,
        last_heartbeat = CURRENT_TIMESTAMP
    `
      )
      .run(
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
        node.status,
        node.projectId
      );
    if (requirePersistence && !persisted.changes) throw new IngestionNotPersistedError();
  }

  // Get Server Nodes
  public async getServerNodes(): Promise<ServerFleetNode[]> {
    // Hide stale external nodes without mutating storage during dashboard reads.
    // Preserve the existing seed-node exceptions and deduplicate within each project.
    const rows = (await db
      .prepare(
        `
      SELECT * FROM server_nodes
      WHERE (project_id, id) IN (
        SELECT project_id, id FROM (
          SELECT project_id, id, ROW_NUMBER() OVER (
            PARTITION BY project_id, name ORDER BY last_heartbeat DESC, id DESC
          ) as rn
          FROM server_nodes
          WHERE id LIKE 'node-api-%'
             OR id LIKE 'node-worker-%'
             OR last_heartbeat IS NULL
             OR last_heartbeat >= datetime('now', '-5 minutes')
        ) WHERE rn = 1
      )
      ORDER BY name ASC, project_id ASC, id ASC
    `
      )
      .all()) as any[];

    return rows.map((r) => ({
      id: r.id,
      projectId: r.project_id,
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

  // Stale-node cleanup is an explicit maintenance operation, never a read side effect.
  public async pruneStaleServerNodes(): Promise<number> {
    const result = await db
      .prepare(
        `
      DELETE FROM server_nodes
      WHERE id NOT LIKE 'node-api-%'
        AND id NOT LIKE 'node-worker-%'
        AND last_heartbeat < datetime('now', '-5 minutes')
    `
      )
      .run();
    return result.changes;
  }

  // Get Incidents from SQLite
  public async getIncidents(projectId?: string): Promise<Incident[]> {
    const rows =
      projectId && projectId !== 'all'
        ? ((await db
            .prepare('SELECT * FROM incidents WHERE project_id = ? ORDER BY created_at DESC')
            .all(projectId)) as any[])
        : ((await db.prepare('SELECT * FROM incidents ORDER BY created_at DESC').all()) as any[]);

    return await Promise.all(
      rows.map(async (r) => {
        let responders: string[] = [];
        try {
          responders = JSON.parse(r.responders_json || '[]');
        } catch (_) {}

        const rawSev = (r.severity || '').toString().toLowerCase();
        let mappedSev: 'P1' | 'P2' | 'P3' | 'P4' = 'P3';
        if (rawSev === 'critical' || rawSev === 'p1' || rawSev === 'p0') {
          mappedSev = 'P1';
        } else if (rawSev === 'major' || rawSev === 'p2') {
          mappedSev = 'P2';
        } else if (rawSev === 'p4' || rawSev === 'low') {
          mappedSev = 'P4';
        }

        return {
          id: r.id,
          incidentNumber: `INC-${r.id.replace(/^inc-/, '')}`,
          title: r.title,
          severity: mappedSev,
          status: r.status as any,
          project: await this.getProjectName(r.project_id),
          service: r.affected_service,
          startedAt: r.started_at,
          duration: r.resolved_at ? '8m' : 'Active (34m)',
          assignee: responders[0] || 'Unassigned',
          summary: r.impact_summary || '',
          rootCause: r.root_cause || '',
          evidenceCount: 4,
        };
      })
    );
  }

  // Update Incident Status (acknowledge, resolve)
  public async updateIncidentStatus(id: string, status: Incident['status']): Promise<boolean> {
    const resolvedAt = status === 'resolved' ? new Date().toISOString() : null;
    const info = await db
      .prepare(
        `
      UPDATE incidents 
      SET status = ?, resolved_at = COALESCE(?, resolved_at) 
      WHERE id = ?
    `
      )
      .run(status, resolvedAt, id);
    return info.changes > 0;
  }

  // Get Alert Rules from SQLite
  public async getAlertRules(projectId?: string, liveProjectsOnly = false): Promise<AlertRule[]> {
    const rows =
      projectId && projectId !== 'all'
        ? ((await db
            .prepare('SELECT * FROM alert_rules WHERE project_id = ? ORDER BY created_at ASC')
            .all(projectId)) as any[])
        : ((await db
            .prepare(
              liveProjectsOnly
                ? 'SELECT * FROM alert_rules WHERE EXISTS (SELECT 1 FROM projects WHERE projects.id = alert_rules.project_id) ORDER BY created_at ASC'
                : 'SELECT * FROM alert_rules ORDER BY created_at ASC'
            )
            .all()) as any[]);

    return rows.map((r) => {
      let channels = ['slack', 'discord'];
      try {
        channels = JSON.parse(r.channels_json || '["slack"]');
      } catch (_) {}

      return {
        id: r.id,
        name: r.name,
        projectId: r.project_id,
        signal: r.metric_target,
        condition: ['greater_than', '>'].includes(r.condition) ? '>' : '<',
        threshold: `${r.threshold}`,
        duration: r.duration_window,
        severity: r.severity as any,
        enabled: Boolean(r.enabled),
        channels: channels as any,
      };
    });
  }

  // Toggle Alert Rule in SQLite
  public async toggleAlertRule(id: string): Promise<boolean> {
    const current = (await db
      .prepare('SELECT enabled FROM alert_rules WHERE id = ?')
      .get(id)) as any;
    if (!current) return false;
    const nextVal = current.enabled ? 0 : 1;
    await db.prepare('UPDATE alert_rules SET enabled = ? WHERE id = ?').run(nextVal, id);
    return Boolean(nextVal);
  }

  // Create Custom Alert Rule in SQLite
  public async createAlertRule(rule: {
    projectId?: string;
    name: string;
    metricTarget: string;
    condition: string;
    threshold: number;
    durationWindow: string;
    severity: string;
    channels?: string[];
  }): Promise<AlertRule> {
    const id = `rule-${crypto.randomUUID()}`;
    const targetProject = rule.projectId || (await this.getFirstProjectId());
    const channels = rule.channels || ['slack', 'webhook'];

    await db
      .prepare(
        `
      INSERT INTO alert_rules (id, project_id, name, metric_target, condition, threshold, duration_window, severity, enabled, channels_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `
      )
      .run(
        id,
        targetProject,
        rule.name,
        rule.metricTarget,
        rule.condition,
        rule.threshold,
        rule.durationWindow,
        rule.severity,
        JSON.stringify(channels)
      );

    return {
      id,
      name: rule.name,
      projectId: targetProject,
      signal: rule.metricTarget,
      condition: rule.condition,
      threshold: String(rule.threshold),
      duration: rule.durationWindow,
      severity: rule.severity as any,
      enabled: true,
      channels: channels as any,
    };
  }

  // Delete Alert Rule from SQLite
  public async deleteAlertRule(id: string): Promise<boolean> {
    const res = await db.prepare('DELETE FROM alert_rules WHERE id = ?').run(id);
    return res.changes > 0;
  }

  // Get Team Members from SQLite
  public async getTeamMembers(): Promise<TeamMember[]> {
    const rows = (await db
      .prepare('SELECT * FROM team_members ORDER BY created_at ASC')
      .all()) as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role as any,
      avatarBg: r.avatar_url || r.name.substring(0, 2).toUpperCase(),
      status: r.status as any,
      lastActive: r.last_active || 'Just now',
    }));
  }

  // Add Team Member to SQLite
  public async addTeamMember(m: { name: string; email: string; role: TeamMember['role'] }) {
    const id = `usr-${Date.now()}`;
    await db
      .prepare(
        `
      INSERT INTO team_members (id, name, email, role, avatar_url, status, last_active)
      VALUES (?, ?, ?, ?, ?, 'active', 'Just invited')
    `
      )
      .run(id, m.name, m.email, m.role, m.name.substring(0, 2).toUpperCase());
    return {
      id,
      name: m.name,
      email: m.email,
      role: m.role,
      avatarBg: m.name.substring(0, 2).toUpperCase(),
      status: 'active' as const,
      lastActive: 'Just invited',
    };
  }

  // Get Synthetic Probes from SQLite
  public async getSyntheticProbes(
    projectId?: string,
    liveProjectsOnly = false
  ): Promise<SyntheticProbe[]> {
    const rows =
      projectId && projectId !== 'all'
        ? ((await db
            .prepare('SELECT * FROM synthetic_probes WHERE project_id = ? ORDER BY id ASC')
            .all(projectId)) as any[])
        : ((await db
            .prepare(
              liveProjectsOnly
                ? 'SELECT * FROM synthetic_probes WHERE EXISTS (SELECT 1 FROM projects WHERE projects.id = synthetic_probes.project_id) ORDER BY id ASC'
                : 'SELECT * FROM synthetic_probes ORDER BY id ASC'
            )
            .all()) as any[]);

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      region: r.region,
      city: r.city,
      latencyMs: r.last_latency_ms ?? 0,
      status: r.status === 'operational' ? 'up' : r.status === 'degraded' ? 'slow' : r.status,
      enabled: Boolean(r.enabled),
      lastChecked: r.last_checked ? r.last_checked + ' UTC' : 'Never',
    }));
  }

  // Update Probe Execution Result
  public async updateProbeResult(
    id: string,
    httpStatus: number,
    latencyMs: number,
    status: string
  ) {
    await db
      .prepare(
        `
      UPDATE synthetic_probes
      SET last_http_status = ?, last_latency_ms = ?, status = ?, last_checked = CURRENT_TIMESTAMP
      WHERE id = ?
    `
      )
      .run(httpStatus, latencyMs, status, id);
  }

  // Create Synthetic Probe Endpoint in SQLite
  public async createSyntheticProbe(probe: {
    projectId?: string;
    name: string;
    url: string;
    city: string;
    region: string;
    intervalSeconds?: number;
  }): Promise<SyntheticProbe> {
    const id = `prb-${crypto.randomUUID()}`;
    const targetProject = probe.projectId || (await this.getFirstProjectId());
    const interval = probe.intervalSeconds || 30;

    await db
      .prepare(
        `
      INSERT INTO synthetic_probes (id, project_id, name, url, interval_seconds, city, region, status, last_http_status, last_latency_ms, enabled, last_checked)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, 1, NULL)
    `
      )
      .run(id, targetProject, probe.name, probe.url, interval, probe.city, probe.region);

    return {
      id,
      name: probe.name,
      url: probe.url,
      region: probe.region,
      city: probe.city,
      latencyMs: 0,
      status: 'pending',
      enabled: true,
      lastChecked: 'Never',
    };
  }

  // Delete Synthetic Probe Endpoint from SQLite
  public async deleteSyntheticProbe(id: string): Promise<boolean> {
    const res = await db.prepare('DELETE FROM synthetic_probes WHERE id = ?').run(id);
    return res.changes > 0;
  }

  // SQLite Database Diagnostics & Health Checks
  public async getDbDiagnostics() {
    try {
      const isTurso = isTursoActive();
      const [
        projectCount,
        logsCount,
        spansCount,
        errorsCount,
        probesCount,
        vitalsCount,
        incidentsCount,
      ] = await Promise.all([
        db.prepare('SELECT COUNT(*) as count FROM projects').get() as Promise<any>,
        db.prepare('SELECT COUNT(*) as count FROM telemetry_logs').get() as Promise<any>,
        db.prepare('SELECT COUNT(*) as count FROM telemetry_spans').get() as Promise<any>,
        db.prepare('SELECT COUNT(*) as count FROM telemetry_errors').get() as Promise<any>,
        db.prepare('SELECT COUNT(*) as count FROM synthetic_probes').get() as Promise<any>,
        db.prepare('SELECT COUNT(*) as count FROM telemetry_vitals').get() as Promise<any>,
        db.prepare('SELECT COUNT(*) as count FROM incidents').get() as Promise<any>,
      ]);

      const [size, count, journal, sync, foreign] = isTurso
        ? []
        : await Promise.all([
            db.queryOne('PRAGMA page_size'),
            db.queryOne('PRAGMA page_count'),
            db.queryOne('PRAGMA journal_mode'),
            db.queryOne('PRAGMA synchronous'),
            db.queryOne('PRAGMA foreign_keys'),
          ]);
      const pageSize = size?.page_size ?? null;
      const pageCount = count?.page_count ?? null;
      const dbSizeBytes = isTurso ? null : pageSize * pageCount;
      const dbSizeKb = Math.round((dbSizeBytes ?? 0) / 1024);

      return {
        status: 'connected',
        engine: isTurso
          ? 'Turso Cloud (libSQL)'
          : 'SQLite 3 ' + String(journal.journal_mode).toUpperCase(),
        journalMode: journal?.journal_mode ?? 'cloud-managed',
        pageSize,
        pageCount,
        dbSizeBytes,
        dbSizeFormatted: isTurso
          ? 'Provider managed'
          : dbSizeKb > 1024
            ? `${(dbSizeKb / 1024).toFixed(2)} MB`
            : `${dbSizeKb} KB`,
        synchronous: ['OFF', 'NORMAL', 'FULL', 'EXTRA'][sync?.synchronous] ?? 'cloud-managed',
        foreignKeys: isTurso ? 'cloud-managed' : foreign.foreign_keys ? 'ENABLED' : 'DISABLED',
        counts: {
          projects: projectCount?.count || 0,
          logs: logsCount?.count || 0,
          spans: spansCount?.count || 0,
          errors: errorsCount?.count || 0,
          probes: probesCount?.count || 0,
          vitals: vitalsCount?.count || 0,
          incidents: incidentsCount?.count || 0,
        },
      };
    } catch (e: any) {
      return {
        status: 'error',
        engine: 'libSQL',
        error: e.message,
        counts: { projects: 0, logs: 0, spans: 0, errors: 0, probes: 0, vitals: 0, incidents: 0 },
      };
    }
  }

  // Real SQLite Hourly Metrics Aggregation
  public async getHourlyMetrics(projectId?: string): Promise<MetricPoint[]> {
    try {
      const now = new Date();
      const currentHour = now.getUTCHours();
      const hours: MetricPoint[] = [];

      for (let i = 23; i >= 0; i--) {
        const h = (currentHour - i + 24) % 24;
        const label = `${h.toString().padStart(2, '0')}:00`;
        hours.push({
          timestamp: label,
          requests: 0,
          latency: 0,
          errors: 0,
        });
      }

      const projFilter = projectId && projectId !== 'all' ? 'AND project_id = ?' : '';
      const params = projectId && projectId !== 'all' ? [projectId] : [];

      const rows = (await db
        .prepare(
          `
        SELECT 
          strftime('%H:00', created_at) as hour,
          COUNT(*) as reqCount,
          COALESCE(AVG(duration_ms), 24) as avgLat,
          COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) * 100.0 / MAX(COUNT(*), 1), 0) as errRate
        FROM telemetry_spans
        WHERE created_at >= strftime('%Y-%m-%d %H:00:00','now','-23 hours') ${projFilter}
        GROUP BY hour
      `
        )
        .all(...params)) as Array<{
        hour: string;
        reqCount: number;
        avgLat: number;
        errRate: number;
      }>;

      if (rows && rows.length > 0) {
        const rowMap = new Map(rows.map((r) => [r.hour, r]));
        for (const point of hours) {
          const match = rowMap.get(point.timestamp);
          if (match) {
            point.requests = match.reqCount;
            point.latency = Math.round(match.avgLat);
            point.errors = Math.round((match.errRate / 100) * match.reqCount);
          }
        }
      }

      return hours;
    } catch (_) {
      return [];
    }
  }

  // Scheduled runs honor saved policies. A manual override applies only to telemetry.
  public async pruneOldData(retentionDays?: number) {
    if (
      retentionDays !== undefined &&
      (!Number.isSafeInteger(retentionDays) || retentionDays < 1)
    ) {
      throw new RangeError('Invalid retention period');
    }
    await ensureDbInitialized();
    const cutoff = `datetime('now', '-' || COALESCE(?, (
      SELECT retention_days FROM retention_policies WHERE table_name = ? AND retention_days >= 1
    )) || ' days')`;
    const [logs, spans, vitals, errors] = await getRawDbClient().batch(
      [
        {
          sql: `DELETE FROM telemetry_logs WHERE created_at < ${cutoff}`,
          args: [retentionDays ?? null, 'telemetry_logs'],
        },
        {
          sql: `DELETE FROM telemetry_spans WHERE created_at < ${cutoff}`,
          args: [retentionDays ?? null, 'telemetry_spans'],
        },
        {
          sql: `DELETE FROM telemetry_vitals WHERE recorded_at < ${cutoff}`,
          args: [retentionDays ?? null, 'telemetry_vitals'],
        },
        {
          sql: `DELETE FROM telemetry_errors WHERE status = 'resolved' AND created_at < ${cutoff}`,
          args: [null, 'telemetry_errors'],
        },
        'UPDATE retention_policies SET last_pruned = CURRENT_TIMESTAMP',
      ],
      'write'
    );
    return {
      prunedLogs: logs.rowsAffected,
      prunedSpans: spans.rowsAffected,
      prunedVitals: vitals.rowsAffected,
      prunedErrors: errors.rowsAffected,
    };
  }

  // Get active retention policies
  public async getRetentionPolicies(): Promise<
    Array<{
      id: string;
      tableName: string;
      retentionDays: number;
      lastPruned: string;
    }>
  > {
    try {
      const rows = (await db
        .prepare('SELECT id, table_name, retention_days, last_pruned FROM retention_policies')
        .all()) as any[];
      return rows.map((r) => ({
        id: r.id,
        tableName: r.table_name,
        retentionDays: r.retention_days,
        lastPruned: r.last_pruned,
      }));
    } catch (_) {
      return [];
    }
  }

  // Update retention days for specific telemetry table
  public async updateRetentionPolicy(tableName: string, retentionDays: number): Promise<boolean> {
    try {
      const res = await db
        .prepare('UPDATE retention_policies SET retention_days = ? WHERE table_name = ?')
        .run(retentionDays, tableName);
      return res.changes > 0;
    } catch (_) {
      return false;
    }
  }

  // Get Aggregated Stats
  public async getStats() {
    const totalLogs = (await db.prepare('SELECT COUNT(*) as count FROM telemetry_logs').get()) as {
      count: number;
    };
    const totalErrors = (await db
      .prepare("SELECT COUNT(*) as count FROM telemetry_errors WHERE status = 'open'")
      .get()) as { count: number };
    return {
      totalLogs: totalLogs.count,
      totalErrors: totalErrors.count,
    };
  }

  // Batch & OTLP Ingestion Helpers
  public async ingestLog(log: any, defaultProjectId?: string, requirePersistence = false) {
    const targetProject = log.projectId || defaultProjectId || (await this.getFirstProjectId());
    return this.addLog(
      {
        projectId: targetProject,
        level: log.level || 'INFO',
        service: log.service || 'unknown-service',
        message: log.message || '',
        traceId: log.traceId,
        spanId: log.spanId,
        attributes: log.attributes || {},
      },
      requirePersistence
    );
  }

  public async ingestError(err: any, defaultProjectId?: string, requirePersistence = false) {
    const targetProject = err.projectId || defaultProjectId || (await this.getFirstProjectId());
    return this.addError(
      {
        projectId: targetProject,
        type: err.type || 'Error',
        message: err.message || '',
        stack: err.stack,
        file: err.file || 'unknown',
        line: Number(err.line) || 1,
        col: Number(err.col) || 1,
        service: err.service || 'unknown-service',
      },
      requirePersistence
    );
  }

  public async ingestVital(vital: any, defaultProjectId?: string, requirePersistence = false) {
    const targetProject = vital.projectId || defaultProjectId || (await this.getFirstProjectId());
    return this.recordVital(
      targetProject,
      vital.name || 'LCP',
      Number(vital.value) || 0,
      vital.service || 'browser-client',
      requirePersistence
    );
  }

  public async ingestSpan(span: any, defaultProjectId?: string, requirePersistence = false) {
    const targetProject = span.projectId || defaultProjectId || (await this.getFirstProjectId());
    return this.recordSpan(
      {
        id: span.id,
        projectId: targetProject,
        traceId: span.traceId || `tr_${crypto.randomBytes(6).toString('hex')}`,
        parentId: span.parentId,
        name: span.name || 'unnamed_span',
        service: span.service || 'unknown-service',
        durationMs: Number(span.durationMs) || 1,
        startOffsetMs: Number(span.startOffsetMs) || 0,
        status: span.status || 'ok',
        tags: span.tags || {},
      },
      requirePersistence
    );
  }

  // Hot Backup using SQLite 3 WAL Atomic 'VACUUM INTO' (Zero Downtime, Concurrent Read/Write Safe)
  public async createHotBackup(
    destinationPath?: string,
    actor?: { name: string; email: string; role: string }
  ): Promise<DatabaseBackup> {
    if (destinationPath !== undefined) throw new Error('Backup paths are server managed');
    if (isTursoActive()) throw new Error('Use provider-managed backups for remote databases');
    const backupsDir = path.join(
      process.env.DATA_DIR || path.join(process.cwd(), 'data'),
      'backups'
    );
    fs.mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
    const id = `bkp-${crypto.randomUUID()}`;
    const filename = `sentinel-hotbackup-${crypto.randomUUID()}.db`;
    const targetPath = path.join(backupsDir, filename);
    await db.prepare('VACUUM INTO ?').run(targetPath);
    fs.chmodSync(targetPath, 0o600);

    const stats = fs.statSync(targetPath);
    const sizeBytes = stats.size;
    const sizeKb = Math.round(sizeBytes / 1024);
    const sizeFormatted = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${sizeKb} KB`;
    const createdAt = new Date().toISOString();

    await db
      .prepare(
        `INSERT INTO database_backups (id, filename, path, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?)`
      )
      .run(id, filename, targetPath, sizeBytes, createdAt);

    await this.recordAuditLog({
      actorName: actor?.name || 'Sentinel system',
      actorEmail: actor?.email ?? '',
      actorRole: actor?.role || 'System',
      action: 'database:hot_backup',
      targetType: 'database',
      targetId: id,
      details: `Created zero-downtime WAL hot backup via VACUUM INTO: ${filename} (${sizeFormatted}).`,
    });

    // Auto-prune old backups to keep last 10 snapshots
    await this.pruneOldBackups(10);

    return {
      id,
      filename,
      path: targetPath,
      sizeBytes,
      sizeFormatted,
      createdAt,
    };
  }

  // Auto-prune older hot backups beyond retention count
  public async pruneOldBackups(retentionCount = 10): Promise<number> {
    try {
      const rows = (await db
        .prepare('SELECT id, filename, path FROM database_backups ORDER BY created_at DESC')
        .all()) as Array<{ id: string; filename: string; path: string }>;

      if (rows.length <= retentionCount) return 0;

      const toPrune = rows.slice(retentionCount);
      let prunedCount = 0;

      for (const b of toPrune) {
        if (await this.deleteHotBackup(b.id)) prunedCount++;
      }

      return prunedCount;
    } catch (_) {
      return 0;
    }
  }

  // Retrieve list of Hot Backups
  public async listHotBackups(): Promise<DatabaseBackup[]> {
    try {
      const rows = (await db
        .prepare(
          'SELECT id, filename, path, size_bytes, created_at FROM database_backups ORDER BY created_at DESC'
        )
        .all()) as any[];

      return rows.map((r) => {
        const sizeKb = Math.round(r.size_bytes / 1024);
        return {
          id: r.id,
          filename: r.filename,
          path: r.path,
          sizeBytes: r.size_bytes,
          sizeFormatted: sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${sizeKb} KB`,
          createdAt: r.created_at,
        };
      });
    } catch (_) {
      return [];
    }
  }

  // Delete Hot Backup by ID or Filename
  public async deleteHotBackup(idOrFilename: string): Promise<boolean> {
    try {
      const row = (await db
        .prepare('SELECT id, filename, path FROM database_backups WHERE id = ? OR filename = ?')
        .get(idOrFilename, idOrFilename)) as
        { id: string; filename: string; path: string } | undefined;

      if (!row) return false;

      const folder = path.resolve(process.env.DATA_DIR || 'data', 'backups');
      if (
        isTursoActive() ||
        !/^sentinel-hotbackup-[0-9A-Za-z-]+\.db$/.test(row.filename) ||
        path.resolve(row.path) !== path.join(folder, row.filename)
      )
        return false;
      fs.rmSync(row.path, { force: true });

      const res = await db.prepare('DELETE FROM database_backups WHERE id = ?').run(row.id);
      return res.changes > 0;
    } catch (_) {
      return false;
    }
  }

  private scrubAttributes(input: Record<string, unknown>) {
    const scrub = (value: unknown, depth: number): unknown => {
      if (typeof value === 'string') return this.sanitizePii(value);
      if (!value || typeof value !== 'object') return value;
      if (depth >= 12) return '[REDACTED_DEPTH]';
      if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1));
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
          key,
          /password|passwd|authorization|cookie|secret|token|api[-_]?key|ingestion[-_]?key|card[-_]?number/i.test(
            key
          )
            ? '[REDACTED_SENSITIVE]'
            : scrub(item, depth + 1),
        ])
      );
    };
    return scrub(input, 0) as Record<string, unknown>;
  }

  private sanitizePii(text: string): string {
    if (!text) return '';
    return String(text)
      .replace(/\b[a-zA-Z0-9._%+-]{1,254}@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}\b/g, '[REDACTED_EMAIL]')
      .replace(/\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '[REDACTED_CC]')
      .replace(/Bearer\s+[a-z0-9._~+\/=-]+/gi, 'Bearer [REDACTED_TOKEN]');
  }
}

export const serverStore = TelemetryStore.getInstance();
