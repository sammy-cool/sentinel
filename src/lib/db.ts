import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Ensure data directory exists
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'sentinel.db');
const db = new Database(dbPath);

// Enable WAL mode for high performance concurrent reads and writes
db.pragma('journal_mode = WAL');

// Initialize database schema
db.exec(`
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
`);

// Pre-seed default enterprise projects if not exists
const checkProject = db.prepare('SELECT COUNT(*) as count FROM projects').get() as { count: number };
if (checkProject.count === 0) {
  const insertProject = db.prepare(`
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
    'store.acme.co'
  );

  insertProject.run(
    'proj-2',
    'Core API Gateway',
    'core-api-gateway',
    'nodejs',
    'production',
    'healthy',
    99.95,
    'snt_live_gw_1a2b3c4d5e6f',
    'api.acme.co'
  );

  insertProject.run(
    'proj-3',
    'Customer Portal',
    'customer-portal',
    'react',
    'production',
    'healthy',
    99.99,
    'snt_live_portal_9876543210ab',
    'app.acme.co'
  );
}

export default db;
