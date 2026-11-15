import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import os from 'os';

// Ensure data directory exists (use tmpfs on containerized hosts to avoid OverlayFS mmap copy-up faults)
const isContainer = Boolean(process.env.RENDER || process.env.CONTAINER);
// eslint-disable-next-line sonarjs/publicly-writable-directories
const dataDir =
  process.env.DATA_DIR ||
  (isContainer ? path.join(os.tmpdir(), 'sentinel-data') : path.join(process.cwd(), 'data'));
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'sentinel.db');

let _dbInstance: any = null;

// Initialize database schema
function initSchema(targetDb: any) {
  targetDb.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL,
    environment TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'healthy',
    uptime REAL NOT NULL DEFAULT 100.0,
    ingestion_key TEXT NOT NULL UNIQUE,
    domain TEXT NOT NULL,
    rotation_schedule TEXT DEFAULT 'none',
    last_rotated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    secondary_key TEXT,
    auto_rotate INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS telemetry_logs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    level TEXT NOT NULL,
    service TEXT NOT NULL,
    message TEXT NOT NULL,
    trace_id TEXT,
    span_id TEXT,
    attributes_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS telemetry_errors (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    stack TEXT,
    file TEXT,
    line INTEGER,
    col INTEGER,
    service TEXT NOT NULL,
    occurrences INTEGER DEFAULT 1,
    affected_users INTEGER DEFAULT 1,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    environment TEXT NOT NULL DEFAULT 'production',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS telemetry_metrics (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    value REAL NOT NULL,
    unit TEXT,
    service TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS telemetry_vitals (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    value REAL NOT NULL,
    status TEXT NOT NULL,
    service TEXT NOT NULL,
    recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS telemetry_spans (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    trace_id TEXT NOT NULL,
    parent_id TEXT,
    name TEXT NOT NULL,
    service TEXT NOT NULL,
    duration_ms REAL NOT NULL,
    start_offset_ms REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ok',
    tags_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS server_nodes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    cpu_percent REAL NOT NULL,
    ram_percent REAL NOT NULL,
    heap_used_mb REAL NOT NULL,
    heap_total_mb REAL NOT NULL,
    event_loop_lag_ms REAL NOT NULL,
    disk_usage_percent REAL NOT NULL,
    network_throughput_mb REAL NOT NULL,
    uptime_hours REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'healthy',
    last_heartbeat DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS incidents (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL,
    status TEXT NOT NULL,
    root_cause TEXT,
    affected_service TEXT NOT NULL,
    impact_summary TEXT,
    started_at TEXT NOT NULL,
    resolved_at TEXT,
    responders_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS alert_rules (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    metric_target TEXT NOT NULL,
    condition TEXT NOT NULL,
    threshold REAL NOT NULL,
    duration_window TEXT NOT NULL,
    severity TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    channels_json TEXT,
    last_triggered DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS team_members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL,
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    last_active TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS synthetic_probes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    interval_seconds INTEGER NOT NULL DEFAULT 30,
    city TEXT NOT NULL,
    region TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'up',
    last_http_status INTEGER DEFAULT 200,
    last_latency_ms REAL DEFAULT 0,
    last_checked DATETIME DEFAULT CURRENT_TIMESTAMP,
    enabled INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS retention_policies (
    id TEXT PRIMARY KEY,
    table_name TEXT NOT NULL UNIQUE,
    retention_days INTEGER NOT NULL DEFAULT 30,
    last_pruned DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    project_id TEXT,
    actor_name TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT NOT NULL,
    ip_address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS database_backups (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL UNIQUE,
    path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- High-Performance Composite Indices for Sub-Millisecond Telemetry Queries
  CREATE INDEX IF NOT EXISTS idx_logs_proj_created ON telemetry_logs (project_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_logs_trace ON telemetry_logs (trace_id);
  CREATE INDEX IF NOT EXISTS idx_spans_proj_trace ON telemetry_spans (project_id, trace_id);
  CREATE INDEX IF NOT EXISTS idx_spans_created ON telemetry_spans (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_errors_proj_status ON telemetry_errors (project_id, status);
  CREATE INDEX IF NOT EXISTS idx_vitals_proj_recorded ON telemetry_vitals (project_id, recorded_at DESC);
  CREATE INDEX IF NOT EXISTS idx_incidents_proj ON incidents (project_id, status);
  CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_probes_proj ON synthetic_probes (project_id, enabled);
  CREATE INDEX IF NOT EXISTS idx_nodes_proj ON server_nodes (project_id, status);
  CREATE INDEX IF NOT EXISTS idx_backups_created ON database_backups (created_at DESC);
  `);

  // Non-destructive schema migrations for existing tables
  try {
    targetDb.exec("ALTER TABLE projects ADD COLUMN rotation_schedule TEXT DEFAULT 'none'");
  } catch (_) {}
  try {
    targetDb.exec('ALTER TABLE projects ADD COLUMN last_rotated_at DATETIME');
    targetDb.exec(
      'UPDATE projects SET last_rotated_at = CURRENT_TIMESTAMP WHERE last_rotated_at IS NULL'
    );
  } catch (_) {}
  try {
    targetDb.exec('ALTER TABLE projects ADD COLUMN secondary_key TEXT');
  } catch (_) {}
  try {
    targetDb.exec('ALTER TABLE projects ADD COLUMN auto_rotate INTEGER DEFAULT 0');
  } catch (_) {}
}

// Seed initial baseline telemetry & metadata if tables are empty
function seedInitialData(targetDb: any = db) {
  // Pre-seed default enterprise project if not exists
  const checkProject = targetDb.prepare('SELECT COUNT(*) as count FROM projects').get() as {
    count: number;
  };
  if (checkProject.count === 0) {
    const insertProject = targetDb.prepare(`
      INSERT INTO projects (id, name, slug, platform, environment, status, uptime, ingestion_key, domain)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProject.run(
      'proj-1',
      'E-Commerce Storefront',
      'ecommerce-storefront',
      'nextjs',
      'production',
      'healthy',
      99.98,
      'snt_live_ecom_7f8a9b2c3d4e',
      'store.sentinel.dev'
    );
  }

  // Pre-seed default incidents if empty
  const checkIncidents = targetDb.prepare('SELECT COUNT(*) as count FROM incidents').get() as {
    count: number;
  };
  if (checkIncidents.count === 0) {
    const insertInc = targetDb.prepare(`
      INSERT INTO incidents (id, project_id, title, severity, status, root_cause, affected_service, impact_summary, started_at, resolved_at, responders_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertInc.run(
      'inc-1',
      'proj-1',
      'PostgreSQL Connection Pool Saturation on Checkout',
      'critical',
      'investigating',
      'Lock contention on orders table during concurrent decrement transactions.',
      'order-service',
      '42 checkout requests received HTTP 504 Gateway Timeout.',
      '14:08 UTC',
      null,
      JSON.stringify(['Alex Rivera (On-Call SRE)', 'Priya Patel (Lead DBA)'])
    );

    insertInc.run(
      'inc-2',
      'proj-2',
      'Stripe Webhook Delivery ETIMEDOUT Spikes',
      'major',
      'resolved',
      'Upstream payment provider transient DNS resolution failure on us-east egress.',
      'payment-service',
      'Elevated p99 latency by 320ms for 8 minutes.',
      '09:22 UTC',
      '09:30 UTC',
      JSON.stringify(['Marcus Chen (Platform)'])
    );
  }

  // Pre-seed default alert rules if empty
  const checkRules = targetDb.prepare('SELECT COUNT(*) as count FROM alert_rules').get() as {
    count: number;
  };
  if (checkRules.count === 0) {
    const insertRule = targetDb.prepare(`
      INSERT INTO alert_rules (id, project_id, name, metric_target, condition, threshold, duration_window, severity, enabled, channels_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertRule.run(
      'rule-1',
      'proj-1',
      'p95 API Latency Exceeds 300ms',
      'api.latency.p95',
      'greater_than',
      300,
      '5m',
      'critical',
      1,
      JSON.stringify(['#alerts-critical (Slack)', 'PagerDuty (Primary SRE)'])
    );

    insertRule.run(
      'rule-2',
      'proj-1',
      'HTTP Error Rate Exceeds 1.0%',
      'http.error_rate',
      'greater_than',
      1.0,
      '3m',
      'critical',
      1,
      JSON.stringify(['#alerts-critical (Slack)', 'Discord SRE Channel'])
    );

    insertRule.run(
      'rule-3',
      'proj-1',
      'Node.js Event Loop Lag Exceeds 20ms',
      'nodejs.event_loop_lag',
      'greater_than',
      20,
      '2m',
      'warning',
      1,
      JSON.stringify(['#infra-sre (Slack)'])
    );

    insertRule.run(
      'rule-4',
      'proj-1',
      'Core Web Vital LCP Exceeds 2.5s',
      'rum.vital.lcp',
      'greater_than',
      2.5,
      '10m',
      'warning',
      1,
      JSON.stringify(['#frontend-perf (Slack)'])
    );
  }

  // Pre-seed default team members if empty
  const checkTeam = targetDb.prepare('SELECT COUNT(*) as count FROM team_members').get() as {
    count: number;
  };
  if (checkTeam.count === 0) {
    const insertMember = targetDb.prepare(`
      INSERT INTO team_members (id, name, email, role, avatar_url, status, last_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertMember.run(
      'usr-1',
      'Alex Rivera',
      'alex@sentinel.dev',
      'Admin',
      'AR',
      'active',
      'Active now'
    );
    insertMember.run(
      'usr-2',
      'Priya Patel',
      'priya@sentinel.dev',
      'SRE',
      'PP',
      'active',
      '12m ago'
    );
    insertMember.run(
      'usr-3',
      'Marcus Chen',
      'marcus@sentinel.dev',
      'Developer',
      'MC',
      'active',
      '45m ago'
    );
    insertMember.run(
      'usr-4',
      'Sarah Jensen',
      'sarah@sentinel.dev',
      'Viewer',
      'SJ',
      'active',
      '2h ago'
    );
  }

  // Pre-seed default synthetic probes if empty
  const checkProbes = targetDb.prepare('SELECT COUNT(*) as count FROM synthetic_probes').get() as {
    count: number;
  };
  if (checkProbes.count === 0) {
    const insertProbe = targetDb.prepare(`
      INSERT INTO synthetic_probes (id, project_id, name, url, interval_seconds, city, region, status, last_http_status, last_latency_ms, enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProbe.run(
      'prb-1',
      'proj-1',
      'US East Edge',
      'http://localhost:3000/',
      30,
      'North Virginia (us-east-1)',
      'AWS Egress',
      'up',
      200,
      24,
      1
    );
    insertProbe.run(
      'prb-2',
      'proj-1',
      'EU Central Edge',
      'http://localhost:3000/',
      30,
      'Frankfurt (eu-central-1)',
      'GCP Egress',
      'up',
      200,
      38,
      1
    );
    insertProbe.run(
      'prb-3',
      'proj-1',
      'Asia Pacific Edge',
      'http://localhost:3000/',
      30,
      'Tokyo (ap-northeast-1)',
      'AWS Egress',
      'up',
      200,
      62,
      1
    );
    insertProbe.run(
      'prb-4',
      'proj-1',
      'Local User Backend',
      'http://localhost:2900/',
      30,
      'Localhost Loopback',
      'Local Node Agent',
      'up',
      200,
      4,
      1
    );
  }

  // Pre-seed default retention policies if empty
  const checkRetention = targetDb
    .prepare('SELECT COUNT(*) as count FROM retention_policies')
    .get() as {
    count: number;
  };
  if (checkRetention.count === 0) {
    const insertRet = targetDb.prepare(`
      INSERT INTO retention_policies (id, table_name, retention_days)
      VALUES (?, ?, ?)
    `);

    insertRet.run('ret-1', 'telemetry_logs', 30);
    insertRet.run('ret-2', 'telemetry_spans', 14);
    insertRet.run('ret-3', 'telemetry_errors', 60);
    insertRet.run('ret-4', 'telemetry_vitals', 30);
  }

  // Pre-seed default audit trail if empty
  const checkAudit = targetDb.prepare('SELECT COUNT(*) as count FROM audit_logs').get() as {
    count: number;
  };
  if (checkAudit.count === 0) {
    const insertAudit = targetDb.prepare(`
      INSERT INTO audit_logs (id, project_id, actor_name, actor_email, actor_role, action, target_type, target_id, details, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAudit.run(
      'aud-1',
      'proj-1',
      'Alex Rivera',
      'alex@sentinel.dev',
      'Owner',
      'project:create',
      'project',
      'proj-1',
      'Initialized production workspace with Serene Green identity.',
      '127.0.0.1',
      new Date(Date.now() - 3600000 * 24).toISOString()
    );
    insertAudit.run(
      'aud-2',
      'proj-1',
      'Priya Patel',
      'priya@sentinel.dev',
      'Admin',
      'alert:manage',
      'alert_rule',
      'rule-1',
      'Configured p95 API latency threshold alert at 300ms.',
      '127.0.0.1',
      new Date(Date.now() - 3600000 * 12).toISOString()
    );
  }
}

/**
 * Lazy Singleton Database Initializer
 * Prevents opening SQLite database and acquiring WAL locks during build-time route evaluation.
 */
export function getDb(): any {
  if (!_dbInstance) {
    _dbInstance = new Database(dbPath);
    // Disable mmap completely to prevent OverlayFS copy-up SIGSEGV (Status 139)
    _dbInstance.pragma('mmap_size = 0');
    _dbInstance.pragma('synchronous = NORMAL');
    _dbInstance.pragma('cache_size = -2000');
    _dbInstance.pragma('foreign_keys = ON');
    _dbInstance.pragma('busy_timeout = 5000');

    // On containerized environments, avoid -shm shared-memory file locks that crash under OverlayFS
    try {
      if (process.env.RENDER || process.env.CONTAINER) {
        _dbInstance.pragma('journal_mode = TRUNCATE');
      } else {
        _dbInstance.pragma('journal_mode = WAL');
      }
    } catch {
      _dbInstance.pragma('journal_mode = DELETE');
    }

    initSchema(_dbInstance);
    seedInitialData(_dbInstance);
  }
  return _dbInstance;
}

// Transparent Proxy wrapper so all existing `db.prepare(...)`, `db.transaction(...)`, etc. work seamlessly
export const db: any = new Proxy(
  {},
  {
    get(_target, prop) {
      const instance = getDb();
      const val = instance[prop];
      return typeof val === 'function' ? val.bind(instance) : val;
    },
  }
);

export { initSchema, seedInitialData };
export default db;
