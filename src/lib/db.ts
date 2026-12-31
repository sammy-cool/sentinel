import { createClient, type Client } from '@libsql/client';
import path from 'path';
import fs from 'fs';
import os from 'os';

export function getTursoConfig(
  env: Record<string, string | undefined> = process.env
): { url: string; authToken?: string } | null {
  const tursoUrl =
    env.TURSO_DATABASE_URL ||
    (env.DATABASE_URL?.startsWith('libsql://') || env.DATABASE_URL?.startsWith('https://')
      ? env.DATABASE_URL
      : undefined);

  if (!tursoUrl) return null;

  const authToken = env.TURSO_AUTH_TOKEN || env.TURSO_TOKEN;
  return { url: tursoUrl, authToken: authToken || undefined };
}

export function isTursoActive(env: Record<string, string | undefined> = process.env): boolean {
  return getTursoConfig(env) !== null;
}

const SPAN_TABLE = `  CREATE TABLE IF NOT EXISTS telemetry_spans (
    id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    trace_id TEXT NOT NULL,
    parent_id TEXT,
    name TEXT NOT NULL,
    service TEXT NOT NULL,
    duration_ms REAL NOT NULL,
    start_offset_ms REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ok',
    tags_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (project_id, trace_id, id)
  );`;

const NODE_TABLE = `  CREATE TABLE IF NOT EXISTS server_nodes (
    id TEXT NOT NULL,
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
    last_heartbeat DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (project_id, id)
  );`;

const DELETE_PROJECT_TRIGGER = `  CREATE TRIGGER IF NOT EXISTS delete_project_data AFTER DELETE ON projects BEGIN
    DELETE FROM telemetry_logs WHERE project_id = OLD.id;
    DELETE FROM telemetry_spans WHERE project_id = OLD.id;
    DELETE FROM telemetry_vitals WHERE project_id = OLD.id;
    DELETE FROM telemetry_errors WHERE project_id = OLD.id;
    DELETE FROM telemetry_metrics WHERE project_id = OLD.id;
    DELETE FROM incidents WHERE project_id = OLD.id;
    DELETE FROM server_nodes WHERE project_id = OLD.id;
    DELETE FROM alert_rules WHERE project_id = OLD.id;
    DELETE FROM synthetic_probes WHERE project_id = OLD.id;
  END;`;

const SCHEMA_DDL = `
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

  ${SPAN_TABLE}

  ${NODE_TABLE}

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

  INSERT INTO retention_policies (id, table_name, retention_days)
    VALUES ('ret-1', 'telemetry_logs', 30), ('ret-2', 'telemetry_spans', 14),
           ('ret-3', 'telemetry_errors', 60), ('ret-4', 'telemetry_vitals', 30)
    ON CONFLICT(table_name) DO NOTHING;

  -- Run inside the DELETE statement, including on existing databases without foreign keys.
  -- Historical audit entries intentionally survive removal of their project.
  ${DELETE_PROJECT_TRIGGER}

  CREATE INDEX IF NOT EXISTS idx_metrics_project ON telemetry_metrics (project_id);
  CREATE INDEX IF NOT EXISTS idx_rules_project ON alert_rules (project_id);
  CREATE INDEX IF NOT EXISTS idx_spans_proj_created ON telemetry_spans (project_id, created_at DESC);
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
`;

let _rawClient: Client | null = null;

let _initPromise: Promise<void> | null = null;
export const SCHEMA_VERSION = 1;

function localDbPath(): string {
  const isContainer = Boolean(process.env.RENDER || process.env.CONTAINER);
  if (process.env.NODE_ENV === 'production' && isContainer && !process.env.DATA_DIR) {
    throw new Error(
      'Persistent storage is required in production. Configure TURSO_DATABASE_URL or DATA_DIR.'
    );
  }
  const dir =
    process.env.DATA_DIR ||
    (isContainer ? path.join(os.tmpdir(), 'sentinel-data') : path.join(process.cwd(), 'data'));
  return path.join(dir, 'sentinel.db');
}

export function getMigrationTarget(): { kind: 'remote' } | { kind: 'local'; path: string } {
  return isTursoActive() ? { kind: 'remote' } : { kind: 'local', path: localDbPath() };
}

export async function readSchemaVersion(client: Pick<Client, 'execute'>): Promise<number> {
  const found = await client.execute(
    "SELECT name FROM sqlite_schema WHERE type='table' AND name='sentinel_schema_version'"
  );
  if (!found.rows.length) return 0;
  const result = await client.execute('SELECT version FROM sentinel_schema_version WHERE id=1');
  return Number(result.rows[0]?.version ?? 0);
}

export function getRawDbClient(allowCreate = false): Client {
  if (!_rawClient) {
    const turso = getTursoConfig();
    if (turso) {
      _rawClient = createClient({ url: turso.url, authToken: turso.authToken });
    } else {
      const dbPath = localDbPath();
      if (allowCreate) fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      else if (!fs.existsSync(dbPath))
        throw new Error('Sentinel database requires explicit migration');
      _rawClient = createClient({ url: `file:${dbPath}` });
    }
  }
  return _rawClient;
}

// SQLite requires a table rebuild to replace a primary key. Hold a write
// transaction while checking the schema, copying existing rows and restoring indexes.
const SCOPED_TABLES = [
  { name: 'telemetry_spans', ddl: SPAN_TABLE, key: ['project_id', 'trace_id', 'id'] },
  { name: 'server_nodes', ddl: NODE_TABLE, key: ['project_id', 'id'] },
];

// Conservatively stop on custom external schema dependencies. In particular,
// dropping a referenced table could cascade data when foreign keys are enabled.
async function assertSafeSchemaRebuild(
  tx: Awaited<ReturnType<Client['transaction']>>,
  table: string
) {
  const { rows: external } = await tx.execute({
    sql: `SELECT name FROM sqlite_schema WHERE sql IS NOT NULL AND (
      type = 'view' OR (
        type = 'trigger' AND tbl_name <> ?
        AND name NOT IN ('delete_project_data', 'require_project_telemetry_spans', 'require_project_server_nodes', 'require_project_telemetry_logs', 'require_project_telemetry_errors', 'require_project_telemetry_vitals', 'require_project_telemetry_metrics', 'require_project_incidents', 'require_project_alert_rules', 'require_project_synthetic_probes')
      )
    )`,
    args: [table],
  });
  if (external.length)
    throw new Error('Telemetry migration requires review of custom views or external triggers');
  const { rows: foreignKeys } = await tx.execute({
    sql: `SELECT s.name FROM sqlite_schema AS s JOIN pragma_foreign_key_list(s.name) AS fk
      WHERE s.type = 'table' AND (lower(s.name) = lower(?) OR lower(fk."table") = lower(?))`,
    args: [table, table],
  });
  if (foreignKeys.length)
    throw new Error('Telemetry migration requires review of custom foreign keys');
}

async function migrateScopedTelemetryKeys(tx: Awaited<ReturnType<Client['transaction']>>) {
  for (const table of SCOPED_TABLES) {
    const { rows } = await tx.execute(`PRAGMA table_info(${table.name})`);
    const actual = rows
      .filter((row) => Number(row.pk) > 0)
      .sort((a, b) => Number(a.pk) - Number(b.pk))
      .map((row) => row.name);
    if (JSON.stringify(actual) !== JSON.stringify(table.key)) {
      if (JSON.stringify(actual) !== JSON.stringify(['id'])) {
        throw new Error(`Unexpected telemetry primary key: ${table.name}`);
      }
      await assertSafeSchemaRebuild(tx, table.name);
      const { rows: objects } = await tx.execute({
        sql: "SELECT sql FROM sqlite_schema WHERE tbl_name = ? AND type IN ('index', 'trigger') AND sql IS NOT NULL",
        args: [table.name],
      });
      const columns = rows
        .map((row) => '"' + String(row.name).replaceAll('"', '""') + '"')
        .join(', ');
      const replacement = table.name + '_new_pk';
      await tx.batch([
        'DROP TRIGGER IF EXISTS delete_project_data',
        table.ddl.replace(
          `CREATE TABLE IF NOT EXISTS ${table.name}`,
          `CREATE TABLE ${replacement}`
        ),
        `INSERT INTO ${replacement} (rowid, ${columns}) SELECT rowid, ${columns} FROM ${table.name}`,
        `DROP TABLE ${table.name}`,
        `ALTER TABLE ${replacement} RENAME TO ${table.name}`,
        ...objects.map((object) => String(object.sql)),
        DELETE_PROJECT_TRIGGER,
      ]);
    }
    // Preserve historic orphan rows, but reject new writes referencing deleted projects.
    await tx.execute(`CREATE TRIGGER IF NOT EXISTS require_project_${table.name}
        BEFORE INSERT ON ${table.name}
        WHEN NOT EXISTS (SELECT 1 FROM projects WHERE id = NEW.project_id)
        BEGIN SELECT RAISE(ABORT, 'Telemetry project does not exist'); END;`);
  }
  // Additive guards: do not rebuild these tables or delete historic rows.
  for (const name of [
    'telemetry_logs',
    'telemetry_errors',
    'telemetry_vitals',
    'telemetry_metrics',
  ]) {
    await tx.execute(`CREATE TRIGGER IF NOT EXISTS require_project_${name}
        BEFORE INSERT ON ${name}
        WHEN NOT EXISTS (SELECT 1 FROM projects WHERE id = NEW.project_id)
        BEGIN SELECT RAISE(ABORT, 'Telemetry project does not exist'); END;`);
  }
  for (const name of ['incidents', 'alert_rules', 'synthetic_probes']) {
    await tx.execute(`CREATE TRIGGER IF NOT EXISTS require_project_${name}
        BEFORE INSERT ON ${name}
        WHEN NOT EXISTS (SELECT 1 FROM projects WHERE id = NEW.project_id)
        BEGIN SELECT RAISE(ABORT, 'Operational project does not exist'); END;`);
  }
}

async function runMigrations(client: Awaited<ReturnType<Client['transaction']>>): Promise<void> {
  const { rows } = await client.execute('PRAGMA table_info(projects)');
  const columns = new Set(rows.map((row) => row.name));
  const migrations = [
    ['rotation_schedule', "ALTER TABLE projects ADD COLUMN rotation_schedule TEXT DEFAULT 'none'"],
    ['last_rotated_at', 'ALTER TABLE projects ADD COLUMN last_rotated_at DATETIME'],
    ['secondary_key', 'ALTER TABLE projects ADD COLUMN secondary_key TEXT'],
    ['auto_rotate', 'ALTER TABLE projects ADD COLUMN auto_rotate INTEGER DEFAULT 0'],
  ];
  const pending = migrations.filter(([column]) => !columns.has(column)).map(([, sql]) => sql);
  if (pending.length) {
    pending.push(
      'UPDATE projects SET last_rotated_at = CURRENT_TIMESTAMP WHERE last_rotated_at IS NULL'
    );
    await client.batch(pending);
  }
}

export async function seedInitialData(client: Client = getRawDbClient()): Promise<void> {
  const checkProject = await client.execute('SELECT COUNT(*) as count FROM projects');
  const count = Number(checkProject.rows[0]?.count || 0);
  if (count === 0) {
    await client.execute({
      sql: `INSERT INTO projects (id, name, slug, platform, environment, status, uptime, ingestion_key, domain)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        'proj-1',
        'E-Commerce Storefront',
        'ecommerce-storefront',
        'nextjs',
        'production',
        'healthy',
        99.98,
        'snt_live_ecom_7f8a9b2c3d4e',
        'store.sentinel.dev',
      ],
    });
  }

  const checkIncidents = await client.execute('SELECT COUNT(*) as count FROM incidents');
  if (Number(checkIncidents.rows[0]?.count || 0) === 0) {
    await client.batch(
      [
        {
          sql: `INSERT INTO incidents (id, project_id, title, severity, status, root_cause, affected_service, impact_summary, started_at, resolved_at, responders_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            JSON.stringify(['Alex Rivera (On-Call SRE)', 'Priya Patel (Lead DBA)']),
          ],
        },
        {
          sql: `INSERT INTO incidents (id, project_id, title, severity, status, root_cause, affected_service, impact_summary, started_at, resolved_at, responders_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'inc-2',
            'proj-1',
            'Stripe Webhook Delivery ETIMEDOUT Spikes',
            'major',
            'resolved',
            'Upstream payment provider transient DNS resolution failure on us-east egress.',
            'payment-service',
            'Elevated p99 latency by 320ms for 8 minutes.',
            '09:22 UTC',
            '09:30 UTC',
            JSON.stringify(['Marcus Chen (Platform)']),
          ],
        },
      ],
      'write'
    );
  }

  const checkRules = await client.execute('SELECT COUNT(*) as count FROM alert_rules');
  if (Number(checkRules.rows[0]?.count || 0) === 0) {
    await client.batch(
      [
        {
          sql: `INSERT INTO alert_rules (id, project_id, name, metric_target, condition, threshold, duration_window, severity, enabled, channels_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'rule-1',
            'proj-1',
            'p95 API Latency Exceeds 300ms',
            'api.latency.p95',
            'greater_than',
            300,
            '5m',
            'critical',
            1,
            JSON.stringify(['#alerts-critical (Slack)', 'PagerDuty (Primary SRE)']),
          ],
        },
        {
          sql: `INSERT INTO alert_rules (id, project_id, name, metric_target, condition, threshold, duration_window, severity, enabled, channels_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'rule-2',
            'proj-1',
            'HTTP Error Rate Exceeds 1.0%',
            'http.error_rate',
            'greater_than',
            1.0,
            '3m',
            'critical',
            1,
            JSON.stringify(['#alerts-critical (Slack)', 'Discord SRE Channel']),
          ],
        },
        {
          sql: `INSERT INTO alert_rules (id, project_id, name, metric_target, condition, threshold, duration_window, severity, enabled, channels_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'rule-3',
            'proj-1',
            'Node.js Event Loop Lag Exceeds 20ms',
            'nodejs.event_loop_lag',
            'greater_than',
            20,
            '2m',
            'warning',
            1,
            JSON.stringify(['#infra-sre (Slack)']),
          ],
        },
        {
          sql: `INSERT INTO alert_rules (id, project_id, name, metric_target, condition, threshold, duration_window, severity, enabled, channels_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'rule-4',
            'proj-1',
            'Core Web Vital LCP Exceeds 2.5s',
            'rum.vital.lcp',
            'greater_than',
            2.5,
            '10m',
            'warning',
            1,
            JSON.stringify(['#frontend-perf (Slack)']),
          ],
        },
      ],
      'write'
    );
  }

  const checkTeam = await client.execute('SELECT COUNT(*) as count FROM team_members');
  if (Number(checkTeam.rows[0]?.count || 0) === 0) {
    await client.batch(
      [
        {
          sql: `INSERT INTO team_members (id, name, email, role, avatar_url, status, last_active)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'usr-1',
            'Alex Rivera',
            'alex@sentinel.dev',
            'Admin',
            'AR',
            'active',
            'Active now',
          ],
        },
        {
          sql: `INSERT INTO team_members (id, name, email, role, avatar_url, status, last_active)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: ['usr-2', 'Priya Patel', 'priya@sentinel.dev', 'SRE', 'PP', 'active', '12m ago'],
        },
        {
          sql: `INSERT INTO team_members (id, name, email, role, avatar_url, status, last_active)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            'usr-3',
            'Marcus Chen',
            'marcus@sentinel.dev',
            'Developer',
            'MC',
            'active',
            '45m ago',
          ],
        },
        {
          sql: `INSERT INTO team_members (id, name, email, role, avatar_url, status, last_active)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: ['usr-4', 'Sarah Jensen', 'sarah@sentinel.dev', 'Viewer', 'SJ', 'active', '2h ago'],
        },
      ],
      'write'
    );
  }

  const checkProbes = await client.execute('SELECT COUNT(*) as count FROM synthetic_probes');
  if (Number(checkProbes.rows[0]?.count || 0) === 0) {
    await client.batch(
      [
        {
          sql: `INSERT INTO synthetic_probes (id, project_id, name, url, interval_seconds, city, region, status, last_http_status, last_latency_ms, enabled)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            1,
          ],
        },
        {
          sql: `INSERT INTO synthetic_probes (id, project_id, name, url, interval_seconds, city, region, status, last_http_status, last_latency_ms, enabled)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            1,
          ],
        },
        {
          sql: `INSERT INTO synthetic_probes (id, project_id, name, url, interval_seconds, city, region, status, last_http_status, last_latency_ms, enabled)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            1,
          ],
        },
        {
          sql: `INSERT INTO synthetic_probes (id, project_id, name, url, interval_seconds, city, region, status, last_http_status, last_latency_ms, enabled)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            1,
          ],
        },
      ],
      'write'
    );
  }

  const checkAudit = await client.execute('SELECT COUNT(*) as count FROM audit_logs');
  if (Number(checkAudit.rows[0]?.count || 0) === 0) {
    await client.batch(
      [
        {
          sql: `INSERT INTO audit_logs (id, project_id, actor_name, actor_email, actor_role, action, target_type, target_id, details, ip_address, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            new Date(Date.now() - 3600000 * 24).toISOString(),
          ],
        },
        {
          sql: `INSERT INTO audit_logs (id, project_id, actor_name, actor_email, actor_role, action, target_type, target_id, details, ip_address, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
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
            new Date(Date.now() - 3600000 * 12).toISOString(),
          ],
        },
      ],
      'write'
    );
  }
}

// Explicit administrator/test operation; request handlers never invoke this.
export async function initSchema(client: Client = getRawDbClient(true)): Promise<void> {
  const existingVersion = await readSchemaVersion(client);
  if (existingVersion > SCHEMA_VERSION)
    throw new Error('Database schema is newer than this version');
  // Local journal mode setup is explicit and precedes the version transaction.
  if (!isTursoActive()) await client.execute('PRAGMA journal_mode = WAL;');
  const tx = await client.transaction('write');
  try {
    // Recheck while holding the write transaction; a newer migration could have
    // committed between the initial read and acquisition of the write lock.
    if ((await readSchemaVersion(tx)) > SCHEMA_VERSION)
      throw new Error('Database schema is newer than this version');
    await tx.executeMultiple(SCHEMA_DDL);
    await runMigrations(tx);
    await migrateScopedTelemetryKeys(tx);
    await tx.execute(
      'CREATE TABLE IF NOT EXISTS sentinel_schema_version (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL)'
    );
    await tx.execute({
      sql: 'INSERT INTO sentinel_schema_version(id,version) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version',
      args: [SCHEMA_VERSION],
    });
    await tx.commit();
  } finally {
    tx.close();
  }
}

async function assertSchemaReady(client: Client): Promise<void> {
  if ((await readSchemaVersion(client)) !== SCHEMA_VERSION)
    throw new Error('Sentinel database requires explicit migration');
  const requiredTables = [
    'projects',
    'telemetry_logs',
    'telemetry_errors',
    'telemetry_metrics',
    'telemetry_vitals',
    'telemetry_spans',
    'server_nodes',
    'incidents',
    'alert_rules',
    'team_members',
    'synthetic_probes',
    'retention_policies',
    'audit_logs',
    'database_backups',
  ];
  const guards = requiredTables
    .filter(
      (name) =>
        name.startsWith('telemetry_') ||
        ['server_nodes', 'incidents', 'alert_rules', 'synthetic_probes'].includes(name)
    )
    .map((name) => 'require_project_' + name);
  const { rows } = await client.execute(
    "SELECT name FROM sqlite_schema WHERE type IN ('table','trigger')"
  );
  const names = new Set(rows.map((row) => String(row.name)));
  if (![...requiredTables, ...guards, 'delete_project_data'].every((name) => names.has(name)))
    throw new Error('Sentinel database schema is incomplete; explicit migration required');
  for (const table of SCOPED_TABLES) {
    const { rows } = await client.execute(`PRAGMA table_info(${table.name})`);
    const actual = rows
      .filter((row) => Number(row.pk) > 0)
      .sort((a, b) => Number(a.pk) - Number(b.pk))
      .map((row) => row.name);
    if (JSON.stringify(actual) !== JSON.stringify(table.key))
      throw new Error('Sentinel database keys require explicit migration');
  }
}

export async function ensureDbInitialized(): Promise<void> {
  if (!_initPromise) {
    _initPromise = (async () => {
      await assertSchemaReady(getRawDbClient());
    })().catch((error: unknown) => {
      _initPromise = null;
      throw error;
    });
  }
  return _initPromise;
}

function normalizeArgs(args: any[]): any[] {
  const flattened = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  return flattened.map((val) => (val === undefined ? null : val));
}

async function executeWithRetry(
  client: Client,
  stmt: { sql: string; args: any[] },
  retries = 6,
  delayMs = 60
): Promise<any> {
  let attempt = 0;
  while (true) {
    try {
      return await client.execute(stmt);
    } catch (err: any) {
      const isBusy =
        err?.code === 'SQLITE_BUSY' ||
        err?.message?.includes('SQLITE_BUSY') ||
        err?.message?.includes('database is locked');
      if (isBusy && attempt < retries) {
        attempt++;
        await new Promise((r) => setTimeout(r, delayMs * attempt));
        continue;
      }
      throw err;
    }
  }
}

export const db = {
  async query<T = any>(sql: string, ...args: any[]): Promise<T[]> {
    await ensureDbInitialized();
    const flatArgs = normalizeArgs(args);
    const res = await executeWithRetry(getRawDbClient(), { sql, args: flatArgs });
    return res.rows as unknown as T[];
  },

  async queryOne<T = any>(sql: string, ...args: any[]): Promise<T | null> {
    await ensureDbInitialized();
    const flatArgs = normalizeArgs(args);
    const res = await executeWithRetry(getRawDbClient(), { sql, args: flatArgs });
    return (res.rows[0] as unknown as T) || null;
  },

  async execute(
    sql: string,
    ...args: any[]
  ): Promise<{ changes: number; lastInsertRowid?: number | bigint }> {
    await ensureDbInitialized();
    const flatArgs = normalizeArgs(args);
    const res = await executeWithRetry(getRawDbClient(), { sql, args: flatArgs });
    return { changes: res.rowsAffected, lastInsertRowid: res.lastInsertRowid };
  },

  async exec(sql: string): Promise<void> {
    await ensureDbInitialized();
    await getRawDbClient().executeMultiple(sql);
  },

  async batch(statements: Array<{ sql: string; args?: any[] }>): Promise<void> {
    await ensureDbInitialized();
    await getRawDbClient().batch(statements, 'write');
  },

  prepare(sql: string) {
    return {
      all: async (...args: any[]) => {
        await ensureDbInitialized();
        const flatArgs = normalizeArgs(args);
        const res = await executeWithRetry(getRawDbClient(), { sql, args: flatArgs });
        return res.rows as any[];
      },
      get: async (...args: any[]) => {
        await ensureDbInitialized();
        const flatArgs = normalizeArgs(args);
        const res = await executeWithRetry(getRawDbClient(), { sql, args: flatArgs });
        return (res.rows[0] as any) || null;
      },
      run: async (...args: any[]) => {
        await ensureDbInitialized();
        const flatArgs = normalizeArgs(args);
        const res = await executeWithRetry(getRawDbClient(), { sql, args: flatArgs });
        return { changes: res.rowsAffected, lastInsertRowid: res.lastInsertRowid };
      },
    };
  },

  transaction(fn: (...args: any[]) => Promise<any> | any) {
    return async (...args: any[]) => {
      await ensureDbInitialized();
      const client = getRawDbClient();
      if (typeof client.transaction === 'function') {
        const tx = await client.transaction('write');
        try {
          const result = await fn(tx, ...args);
          await tx.commit();
          return result;
        } catch (err) {
          await tx.rollback();
          throw err;
        }
      } else {
        return fn(client, ...args);
      }
    };
  },

  pragma: async (_cmd: string) => {
    // libSQL manages memory, pragmas, and concurrency at the driver/cloud level
    return Promise.resolve();
  },
};

export function getDb(): any {
  return db;
}

// Ensure full compatibility across CommonJS, ESM, and tsx module loaders
Object.assign(db, {
  db,
  getDb,
  getRawDbClient,
  getTursoConfig,
  isTursoActive,
  initSchema,
  seedInitialData,
  ensureDbInitialized,
});

export default db;
