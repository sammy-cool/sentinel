'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  Project,
  MetricPoint,
  LogEntry,
  TraceSpan,
  ErrorEvent,
  Incident,
  AlertRule,
  SyntheticProbe,
  WebVitalMetric,
  ApiEndpointMetric,
  DatabaseMetric,
  ServerFleetNode,
  TeamMember,
  ActiveTab,
  TimeRange,
  AuditLogEntry,
} from '@/types';
const EMPTY_TRACE: TraceSpan = {
  id: '',
  name: 'No trace selected',
  service: '',
  durationMs: 0,
  startOffsetMs: 0,
  status: 'ok',
  tags: {},
  children: [],
};

const EMPTY_DATABASE: DatabaseMetric = {
  name: 'Sentinel Primary DB',
  type: 'SQLite / libSQL',
  activeConnections: 0,
  maxConnections: 100,
  avgQueryTimeMs: 0,
  slowQueriesCount: 0,
  cacheHitRatio: 100,
  slowQueries: [],
};

export type Toast = {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message?: string;
};

interface TelemetryContextType {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  timeRange: TimeRange;
  setTimeRange: (range: TimeRange) => void;
  isLive: boolean;
  setIsLive: (live: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;

  // Data
  projects: Project[];
  metrics: MetricPoint[];
  logs: LogEntry[];
  trace: TraceSpan;
  traces: Array<{
    id: string;
    traceId: string;
    name: string;
    service: string;
    status: string;
    durationMs: number;
    rootSpan: TraceSpan;
    isError: boolean;
  }>;
  errors: ErrorEvent[];
  incidents: Incident[];
  alertRules: AlertRule[];
  probes: SyntheticProbe[];
  webVitals: WebVitalMetric[];
  apiEndpoints: ApiEndpointMetric[];
  database: DatabaseMetric;
  servers: ServerFleetNode[];
  team: TeamMember[];
  auditLogs: AuditLogEntry[];
  currentUser: TeamMember;
  setCurrentUser: (user: TeamMember) => void;
  toasts: Toast[];

  // Actions
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
  recordAuditAction: (
    action: string,
    targetType: string,
    targetId: string,
    details: string
  ) => Promise<void>;
  createProject: (
    name: string,
    platform: Project['platform'],
    environment: Project['environment']
  ) => Project;
  toggleProjectPause: (id: string) => Promise<void>;
  rotateProjectKey: (id: string, retainSecondary?: boolean) => Promise<boolean>;
  updateProjectRotationPolicy: (
    id: string,
    policy: {
      rotationSchedule: 'none' | 'daily' | 'weekly' | 'monthly' | '90days';
      autoRotate?: boolean;
    }
  ) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  resolveIncident: (id: string) => void;
  acknowledgeIncident: (id: string) => void;
  toggleAlertRule: (id: string) => void;
  createAlertRule: (rule: {
    name: string;
    signal: string;
    threshold: string;
    severity: AlertRule['severity'];
    duration: string;
  }) => Promise<void>;
  deleteAlertRule: (id: string) => Promise<void>;
  createSyntheticProbe: (probe: {
    name: string;
    url: string;
    city: string;
    region: string;
  }) => Promise<void>;
  deleteSyntheticProbe: (id: string) => Promise<void>;
  ingestCustomTelemetry: (payload: {
    type: string;
    service: string;
    message: string;
    level: LogEntry['level'];
  }) => void;
  triggerSimulatedAnomaly: () => void;
  isSandboxMode: boolean;
  loadDemoSandbox: () => Promise<void>;
  purgeDemoSandbox: () => Promise<void>;
}

const TelemetryContext = createContext<TelemetryContextType | undefined>(undefined);

function applyStreamSyncData(
  data: Record<string, any> = {},
  setters: Record<string, (val: any) => void>
) {
  for (const [key, setter] of Object.entries(setters)) {
    if (Array.isArray(data[key])) {
      setter(data[key]);
    }
  }
}

export function TelemetryProvider({
  children,
  pollEnabled = true,
}: {
  children: ReactNode;
  pollEnabled?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [timeRange, setTimeRange] = useState<TimeRange>('24h');
  const [isLive, setIsLive] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(false);
  const [isSandboxMode, setIsSandboxMode] = useState<boolean>(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [metrics, setMetrics] = useState<MetricPoint[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [trace] = useState<TraceSpan>(EMPTY_TRACE);
  const [traces, setTraces] = useState<any[]>([]);
  const [errors, setErrors] = useState<ErrorEvent[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [alertRules, setAlertRules] = useState<AlertRule[]>([]);
  const [probes, setProbes] = useState<SyntheticProbe[]>([]);
  const [webVitals, setWebVitals] = useState<WebVitalMetric[]>([]);
  const [apiEndpoints] = useState<ApiEndpointMetric[]>([]);
  const [database] = useState<DatabaseMetric>(EMPTY_DATABASE);
  const [servers, setServers] = useState<ServerFleetNode[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [currentUser, setCurrentUser] = useState<TeamMember>({
    id: 'usr-local',
    name: 'Workspace Admin',
    email: 'admin@sentinel.local',
    role: 'Owner',
    avatarBg: 'WA',
    status: 'active',
    lastActive: 'Now',
  });
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = (toast: Omit<Toast, 'id'>) => {
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `toast-${Date.now()}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const recordAuditAction = async (
    action: string,
    targetType: string,
    targetId: string,
    details: string
  ) => {
    try {
      const res = await fetch('/api/v1/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorName: currentUser.name,
          actorEmail: currentUser.email,
          actorRole: currentUser.role,
          action,
          targetType,
          targetId,
          details,
          projectId: selectedProjectId !== 'all' ? selectedProjectId : undefined,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setAuditLogs((prev) => [json.data, ...prev.slice(0, 49)]);
        }
      }
    } catch (_) {}
  };

  const createProject = (
    name: string,
    platform: Project['platform'],
    environment: Project['environment']
  ): Project => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const newProj: Project = {
      id: `proj-${Date.now()}`,
      name,
      slug,
      platform,
      environment,
      status: 'healthy',
      uptime: 100.0,
      requestRate: 12,
      p95Latency: 48,
      errorRate: 0.0,
      ingestionKey: `snt_${environment}_${
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, '').substring(0, 14)
          : Date.now().toString(36)
      }`,
      domain: `${slug}.internal`,
      lastActive: 'Just registered',
    };
    setProjects((prev) => [newProj, ...prev]);

    // Persist to SQLite with exact same id and ingestion key
    fetch('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newProj.id,
        name,
        platform,
        environment,
        ingestionKey: newProj.ingestionKey,
      }),
    }).catch(() => {});

    recordAuditAction(
      'project:create',
      'project',
      newProj.id,
      `Created workspace ${name} (${platform}, ${environment})`
    );

    addToast({
      type: 'success',
      title: 'Project Created',
      message: `${name} is ready. Use key: ${newProj.ingestionKey.substring(0, 16)}...`,
    });
    return newProj;
  };

  const toggleProjectPause = async (id: string) => {
    // Optimistic UI update
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const nextStatus = p.status === 'paused' ? 'healthy' : 'paused';
          return { ...p, status: nextStatus };
        }
        return p;
      })
    );
    try {
      const res = await fetch('/api/v1/projects', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (json.success) {
        recordAuditAction(
          'project:pause',
          'project',
          id,
          `Toggled project status to ${json.data.status}`
        );
        addToast({
          type: json.data.status === 'paused' ? 'warning' : 'success',
          title:
            json.data.status === 'paused'
              ? 'Service Ingestion Paused'
              : 'Service Ingestion Resumed',
          message:
            json.data.status === 'paused'
              ? 'Incoming telemetry events for this project are temporarily dropped'
              : 'Project active and processing incoming events',
        });
      }
    } catch (_) {}
  };

  const rotateProjectKey = async (id: string, retainSecondary = true): Promise<boolean> => {
    try {
      const res = await fetch('/api/v1/projects', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'rotate-key', retainSecondary }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setProjects((prev) =>
          prev.map((p) => {
            if (p.id === id) {
              return {
                ...p,
                ingestionKey: json.data.newKey,
                secondaryKey: json.data.secondaryKey,
                lastRotatedAt: new Date().toISOString(),
              };
            }
            return p;
          })
        );
        recordAuditAction(
          'project:rotate_key',
          'project',
          id,
          `Rotated ingestionKey with grace-period secondary key active`
        );
        addToast({
          type: 'success',
          title: 'Ingestion Key Rotated',
          message: `New key active. Secondary key preserved for zero-downtime transition.`,
        });
        return true;
      }
    } catch (_) {}
    return false;
  };

  const updateProjectRotationPolicy = async (
    id: string,
    policy: {
      rotationSchedule: 'none' | 'daily' | 'weekly' | 'monthly' | '90days';
      autoRotate?: boolean;
    }
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/v1/projects', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action: 'update-rotation-policy',
          rotationSchedule: policy.rotationSchedule,
          autoRotate: policy.autoRotate,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setProjects((prev) =>
          prev.map((p) => {
            if (p.id === id) {
              return {
                ...p,
                rotationSchedule: policy.rotationSchedule,
                autoRotate: policy.autoRotate ?? true,
              };
            }
            return p;
          })
        );
        recordAuditAction(
          'project:update_rotation_policy',
          'project',
          id,
          `Configured automated rotation policy: ${policy.rotationSchedule}`
        );
        addToast({
          type: 'success',
          title: 'Rotation Schedule Updated',
          message: `Ingestion key scheduled for automatic rotation: ${policy.rotationSchedule}.`,
        });
        return true;
      }
    } catch (_) {}
    return false;
  };

  const deleteProject = async (id: string): Promise<boolean> => {
    // Optimistic UI update with safe selectedProjectId fallback
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (selectedProjectId === id) {
        setSelectedProjectId(remaining[0]?.id || 'all');
      }
      return remaining;
    });
    try {
      const res = await fetch(`/api/v1/projects?id=${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        recordAuditAction(
          'project:delete',
          'project',
          id,
          `Permanently purged project workspace and associated telemetry`
        );
        addToast({
          type: 'info',
          title: 'Project Removed',
          message: 'Project and associated telemetry purged permanently from SQLite storage.',
        });
        return true;
      }
    } catch (_) {}
    return false;
  };

  const resolveIncident = (id: string) => {
    setIncidents((prev) =>
      prev.map((inc) => (inc.id === id ? { ...inc, status: 'resolved' } : inc))
    );
    fetch('/api/v1/incidents', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'resolved' }),
    }).catch(() => {});
    recordAuditAction(
      'incident:resolve',
      'incident',
      id,
      `Marked incident ${id} as resolved and closed active escalation`
    );
    addToast({
      type: 'info',
      title: 'Incident Resolved',
      message: 'Resolution timestamp and RCA recorded in audit log.',
    });
  };

  const acknowledgeIncident = (id: string) => {
    setIncidents((prev) =>
      prev.map((inc) => (inc.id === id ? { ...inc, status: 'acknowledged' } : inc))
    );
    fetch('/api/v1/incidents', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'acknowledged' }),
    }).catch(() => {});
    recordAuditAction(
      'incident:acknowledge',
      'incident',
      id,
      `Acknowledged incident ${id} and halted escalation timer`
    );
    addToast({
      type: 'info',
      title: 'Incident Acknowledged',
      message: 'Responder assigned. Escalation timer stopped.',
    });
  };

  const toggleAlertRule = (id: string) => {
    setAlertRules((prev) =>
      prev.map((rule) => {
        if (rule.id === id) {
          const next = !rule.enabled;
          recordAuditAction(
            'alert:manage',
            'alert_rule',
            id,
            `Toggled alert rule ${rule.name} to ${next ? 'enabled' : 'disabled'}`
          );
          addToast({
            type: next ? 'success' : 'info',
            title: next ? 'Alert Rule Enabled' : 'Alert Rule Paused',
            message: rule.name,
          });
          return { ...rule, enabled: next };
        }
        return rule;
      })
    );
    fetch('/api/v1/alerts/rules', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(() => {});
  };

  const createAlertRule = async (rule: {
    name: string;
    signal: string;
    threshold: string;
    severity: AlertRule['severity'];
    duration: string;
  }) => {
    try {
      const res = await fetch('/api/v1/alerts/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: rule.name,
          metricTarget: rule.signal,
          condition: 'greater_than',
          threshold: rule.threshold,
          durationWindow: rule.duration,
          severity: rule.severity,
          projectId: selectedProjectId !== 'all' ? selectedProjectId : undefined,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setAlertRules((prev) => [...prev, json.data]);
          recordAuditAction(
            'alert:create',
            'alert_rule',
            json.data.id,
            `Created alert rule: ${rule.name} (${rule.signal} > ${rule.threshold})`
          );
          addToast({
            type: 'success',
            title: 'Alert Rule Created',
            message: `${rule.name} registered and evaluated on 30s cycle.`,
          });
        }
      }
    } catch (_) {}
  };

  const deleteAlertRule = async (id: string) => {
    setAlertRules((prev) => prev.filter((r) => r.id !== id));
    try {
      await fetch(`/api/v1/alerts/rules?id=${id}`, { method: 'DELETE' });
      recordAuditAction('alert:delete', 'alert_rule', id, `Deleted alert rule ${id}`);
      addToast({
        type: 'info',
        title: 'Alert Rule Deleted',
        message: 'Rule removed from evaluation daemon.',
      });
    } catch (_) {}
  };

  const createSyntheticProbe = async (probe: {
    name: string;
    url: string;
    city: string;
    region: string;
  }) => {
    try {
      const res = await fetch('/api/v1/probes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...probe,
          projectId: selectedProjectId !== 'all' ? selectedProjectId : undefined,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setProbes((prev) => [...prev, json.data]);
          recordAuditAction(
            'probe:create',
            'synthetic_probe',
            json.data.id,
            `Created synthetic probe for ${probe.url} (${probe.region})`
          );
          addToast({
            type: 'success',
            title: 'Synthetic Probe Created',
            message: `Probing ${probe.url} on 30s interval.`,
          });
        }
      }
    } catch (_) {}
  };

  const deleteSyntheticProbe = async (id: string) => {
    setProbes((prev) => prev.filter((p) => p.id !== id));
    try {
      await fetch(`/api/v1/probes?id=${id}`, { method: 'DELETE' });
      recordAuditAction('probe:delete', 'synthetic_probe', id, `Deleted synthetic probe ${id}`);
      addToast({
        type: 'info',
        title: 'Probe Target Deleted',
        message: 'Endpoint removed from continuous synthetic monitoring.',
      });
    } catch (_) {}
  };

  const ingestCustomTelemetry = (payload: {
    type: string;
    service: string;
    message: string;
    level: LogEntry['level'];
  }) => {
    const newLog: LogEntry = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString().substring(11, 23),
      level: payload.level,
      service: payload.service,
      message: payload.message,
      traceId: `tr_${
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, '').substring(0, 12)
          : Date.now().toString(36)
      }`,
      attributes: {
        custom_ingest: true,
        type: payload.type,
      },
    };
    setLogs((prev) => [newLog, ...prev.slice(0, 49)]);

    if (payload.level === 'ERROR') {
      const newErr: ErrorEvent = {
        id: `err-${Date.now()}`,
        type: payload.type || 'CustomIngestionError',
        message: payload.message,
        stackTrace: `Error: ${payload.message}\n    at TelemetryClient.dispatch (sdk/browser.js:42:11)`,
        file: 'src/custom/handler.ts',
        line: 12,
        col: 8,
        service: payload.service,
        occurrences: 1,
        affectedUsers: 1,
        firstSeen: 'Just now',
        lastSeen: 'Just now',
        status: 'open',
        environment: 'production',
      };
      setErrors((prev) => [newErr, ...prev]);
    }

    const currentActiveProj = projects.find((p) => p.id === selectedProjectId) || projects[0];
    if (currentActiveProj) {
      fetch('/api/v1/ingest/batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-sentinel-project-id': currentActiveProj.id,
          Authorization: `Bearer ${currentActiveProj.ingestionKey}`,
        },
        body: JSON.stringify({
          projectId: currentActiveProj.id,
          logs: [
            {
              level: payload.level,
              service: payload.service,
              message: payload.message,
              traceId: newLog.traceId,
              attributes: {
                custom_ingest: true,
                type: payload.type,
              },
            },
          ],
          errors:
            payload.level === 'ERROR'
              ? [
                  {
                    projectId: currentActiveProj.id,
                    type: payload.type || 'CustomIngestionError',
                    message: payload.message,
                    service: payload.service,
                    line: 12,
                    col: 8,
                    file: 'src/custom/handler.ts',
                  },
                ]
              : undefined,
        }),
      }).catch(() => {});
    }

    addToast({
      type: 'success',
      title: 'Telemetry Event Ingested',
      message: `Received 1 ${payload.level} event from ${payload.service}`,
    });
  };

  const triggerSimulatedAnomaly = () => {
    addToast({
      type: 'warning',
      title: 'Simulated Anomaly Triggered',
      message: 'Sudden 340% latency spike injected into Core API Gateway.',
    });
    // Add anomaly log
    ingestCustomTelemetry({
      type: 'LatencySurge',
      service: 'core-api-gateway',
      message: 'Synthetic load generator detected p95 latency exceeded 320ms threshold',
      level: 'WARN',
    });
    // Update server metric
    setServers((prev) =>
      prev.map((s) => (s.id === 'node-api-01' ? { ...s, cpuPercent: 88, eventLoopLagMs: 14.2 } : s))
    );
  };

  // Initial check for demo sandbox mode
  useEffect(() => {
    fetch('/api/v1/sandbox')
      .then((r) => r.json())
      .then((j) => {
        if (j.success && j.isSandboxMode) {
          setIsSandboxMode(true);
        }
      })
      .catch(() => {});
  }, []);

  const loadDemoSandbox = async () => {
    try {
      const res = await fetch('/api/v1/sandbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed' }),
      });
      if (res.ok) {
        setIsSandboxMode(true);
        // Refresh server events immediately
        const streamRes = await fetch('/api/v1/telemetry/stream?limit=100');
        if (streamRes.ok) {
          const json = await streamRes.json();
          if (json.data) {
            applyStreamSyncData(json.data, {
              logs: setLogs,
              errors: setErrors,
              servers: setServers,
              vitals: setWebVitals,
              traces: setTraces,
              projects: setProjects,
              incidents: setIncidents,
              alertRules: setAlertRules,
              team: setTeam,
              probes: setProbes,
              auditLogs: setAuditLogs,
              metrics: setMetrics,
            });
          }
        }
        addToast({
          type: 'success',
          title: 'Demo Sandbox Activated',
          message: 'Loaded realistic traces, errors, and vitals for evaluation.',
        });
      }
    } catch (_) {
      addToast({
        type: 'error',
        title: 'Error Loading Sandbox',
        message: 'Could not initialize demo sandbox data.',
      });
    }
  };

  const purgeDemoSandbox = async () => {
    try {
      const res = await fetch('/api/v1/sandbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'purge' }),
      });
      if (res.ok) {
        setIsSandboxMode(false);
        // Filter out demo entities from local state
        setProjects((prev) => prev.filter((p) => p.id !== 'proj-demo-sandbox'));
        setLogs((prev) => prev.filter((l) => (l as any).projectId !== 'proj-demo-sandbox'));
        setErrors((prev) => prev.filter((e) => (e as any).projectId !== 'proj-demo-sandbox'));
        setTraces((prev) => prev.filter((t) => (t as any).projectId !== 'proj-demo-sandbox'));
        setWebVitals((prev) => prev.filter((v) => (v as any).projectId !== 'proj-demo-sandbox'));
        setProbes((prev) => prev.filter((p) => (p as any).projectId !== 'proj-demo-sandbox'));

        addToast({
          type: 'info',
          title: 'Demo Sandbox Purged',
          message: 'All demo evaluation data removed. Sentinel is in pristine production mode.',
        });
      }
    } catch (_) {
      addToast({
        type: 'error',
        title: 'Purge Failed',
        message: 'Could not purge sandbox data.',
      });
    }
  };

  // Keyboard shortcut listener for Command Palette (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Live telemetry pulse and server sync (every 3 seconds when pollEnabled and isLive are true)
  useEffect(() => {
    if (!pollEnabled || !isLive) return;

    // Fetch newly ingested server events from real API
    const syncServerEvents = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const projParam =
          selectedProjectId && selectedProjectId !== 'all'
            ? `&projectId=${encodeURIComponent(selectedProjectId)}`
            : '';
        const res = await fetch(`/api/v1/telemetry/stream?limit=100${projParam}`);
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            applyStreamSyncData(json.data, {
              logs: setLogs,
              errors: setErrors,
              servers: setServers,
              vitals: setWebVitals,
              traces: setTraces,
              projects: setProjects,
              incidents: setIncidents,
              alertRules: setAlertRules,
              team: setTeam,
              probes: setProbes,
              auditLogs: setAuditLogs,
              metrics: setMetrics,
            });
          }
        }
      } catch (e) {
        // Silent local fallback
      }
    };

    // Initial sync
    syncServerEvents();

    const interval = setInterval(() => {
      syncServerEvents();
    }, 3000);

    return () => clearInterval(interval);
  }, [pollEnabled, isLive, selectedProjectId]);

  return (
    <TelemetryContext.Provider
      value={{
        activeTab,
        setActiveTab,
        selectedProjectId,
        setSelectedProjectId,
        timeRange,
        setTimeRange,
        isLive,
        setIsLive,
        searchQuery,
        setSearchQuery,
        commandPaletteOpen,
        setCommandPaletteOpen,
        onboardingOpen,
        setOnboardingOpen,
        projects,
        metrics,
        logs,
        trace,
        traces,
        errors,
        incidents,
        alertRules,
        probes,
        webVitals,
        apiEndpoints,
        database,
        servers,
        team,
        auditLogs,
        currentUser,
        setCurrentUser,
        toasts,
        addToast,
        removeToast,
        recordAuditAction,
        createProject,
        toggleProjectPause,
        rotateProjectKey,
        updateProjectRotationPolicy,
        deleteProject,
        resolveIncident,
        acknowledgeIncident,
        toggleAlertRule,
        createAlertRule,
        deleteAlertRule,
        createSyntheticProbe,
        deleteSyntheticProbe,
        ingestCustomTelemetry,
        triggerSimulatedAnomaly,
        isSandboxMode,
        loadDemoSandbox,
        purgeDemoSandbox,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry() {
  const context = useContext(TelemetryContext);
  if (!context) {
    throw new Error('useTelemetry must be used within a TelemetryProvider');
  }
  return context;
}
