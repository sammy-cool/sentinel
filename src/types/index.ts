export type Environment = 'production' | 'staging' | 'development';

export type HealthStatus = 'healthy' | 'degraded' | 'critical' | 'maintenance' | 'paused';

export type RotationSchedule = 'none' | 'daily' | 'weekly' | 'monthly' | '90days';

export type Project = {
  id: string;
  name: string;
  slug: string;
  platform: 'nextjs' | 'nodejs' | 'react' | 'python' | 'go' | 'docker';
  environment: Environment;
  status: HealthStatus;
  uptime: number; // e.g. 99.98
  requestRate: number; // req/sec
  p95Latency: number; // ms
  errorRate: number; // percentage e.g. 0.08
  ingestionKey: string;
  domain: string;
  lastActive: string;
  rotationSchedule?: RotationSchedule;
  lastRotatedAt?: string;
  secondaryKey?: string | null;
  autoRotate?: boolean;
};

export type DatabaseBackup = {
  id: string;
  filename: string;
  path: string;
  sizeBytes: number;
  sizeFormatted: string;
  createdAt: string;
};

export type MetricPoint = {
  timestamp: string;
  requests: number;
  latency: number;
  errors: number;
};

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

export type LogEntry = {
  id: string;
  timestamp: string;
  level: LogLevel;
  service: string;
  message: string;
  traceId?: string;
  spanId?: string;
  attributes: Record<string, unknown>;
};

export type TraceSpan = {
  id: string;
  name: string;
  service: string;
  durationMs: number;
  startOffsetMs: number;
  status: 'ok' | 'error';
  tags: Record<string, string>;
  children?: TraceSpan[];
};

export type ErrorEvent = {
  id: string;
  type: string;
  message: string;
  stackTrace: string;
  file: string;
  line: number;
  col: number;
  service: string;
  occurrences: number;
  affectedUsers: number;
  firstSeen: string;
  lastSeen: string;
  status: 'open' | 'investigating' | 'resolved' | 'ignored';
  environment: Environment;
};

export type Incident = {
  id: string;
  incidentNumber: string;
  title: string;
  severity: 'P1' | 'P2' | 'P3' | 'P4';
  status: 'open' | 'acknowledged' | 'mitigated' | 'resolved';
  project: string;
  service: string;
  startedAt: string;
  duration: string;
  assignee: string;
  summary: string;
  rootCause?: string;
  evidenceCount: number;
};

export type AlertRule = {
  projectId?: string;
  id: string;
  name: string;
  signal: string;
  condition: string;
  threshold: string;
  duration: string;
  severity: 'critical' | 'warning' | 'info';
  enabled: boolean;
  channels: ('slack' | 'email' | 'webhook' | 'discord')[];
};

export type SyntheticProbe = {
  id: string;
  name?: string;
  url?: string;
  region: string;
  city: string;
  latencyMs: number;
  status: 'up' | 'slow' | 'down' | 'pending';
  enabled?: boolean;
  sslDaysRemaining?: number;
  lastChecked: string;
};

export type WebVitalMetric = {
  name: 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
  value: number;
  unit: 's' | 'ms' | '';
  status: 'good' | 'needs-improvement' | 'poor';
  target: string;
  description: string;
};

export type ApiEndpointMetric = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  requests: number;
  avgLatency: number;
  p95Latency: number;
  p99Latency: number;
  errorRate: number;
  status2xx: number;
  status4xx: number;
  status5xx: number;
};

export type DatabaseMetric = {
  name: string;
  type: 'PostgreSQL' | 'Redis' | 'MySQL' | 'SQLite / libSQL';
  activeConnections: number;
  maxConnections: number;
  avgQueryTimeMs: number;
  slowQueriesCount: number;
  cacheHitRatio?: number;
  slowQueries: {
    query: string;
    durationMs: number;
    calls: number;
  }[];
};

export type ServerFleetNode = {
  id: string;
  projectId?: string;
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
  status: HealthStatus;
};

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: 'Owner' | 'Admin' | 'Developer' | 'Responder' | 'Viewer';
  avatarBg: string;
  status: 'active' | 'invited';
  lastActive: string;
};

export type AuditLogEntry = {
  id: string;
  projectId?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ipAddress?: string;
  createdAt: string;
};

export type RateLimitStatus = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
};

export type TimeRange = '1h' | '24h' | '7d' | '30d';

export type ActiveTab =
  | 'overview'
  | 'projects'
  | 'rum'
  | 'servers'
  | 'api'
  | 'database'
  | 'logs'
  | 'traces'
  | 'errors'
  | 'uptime'
  | 'incidents'
  | 'ai'
  | 'alerts'
  | 'analytics'
  | 'reports'
  | 'integrations'
  | 'team'
  | 'settings'
  | 'billing'
  | 'design-system';
