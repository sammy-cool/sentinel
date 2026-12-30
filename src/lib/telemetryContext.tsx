'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { hasPermission, type Permission } from '@/lib/rbac';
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
    projectId?: string;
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
  ) => Promise<Project | null>;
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
  }) => Promise<boolean>;
  deleteAlertRule: (id: string) => Promise<void>;
  createSyntheticProbe: (probe: {
    name: string;
    url: string;
    city: string;
    region: string;
  }) => Promise<boolean>;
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

  const addToast = React.useCallback((toast: Omit<Toast, 'id'>) => {
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `toast-${Date.now()}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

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
        signal: AbortSignal.timeout(15000),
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
      if (!res.ok) throw new Error('Audit unavailable');
      const json = await res.json();
      if (!json?.data) throw new Error('No audit entry');
      setAuditLogs((prev) => [
        json.data,
        ...prev.filter((item) => item.id !== json.data.id).slice(0, 49),
      ]);
    } catch {
      addToast({ type: 'warning', title: 'Could not confirm the audit entry' });
    }
  };

  const revision = React.useRef(0);
  const [refresh, setRefresh] = useState(0);
  const pending = React.useRef(new Set<string>());

  // A successful HTTP status does not necessarily mean that a row changed.
  const mutate = async <T,>(
    permission: Permission,
    path: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body?: object
  ): Promise<{ data: T } | null> => {
    if (!hasPermission(currentUser.role, permission)) {
      addToast({ type: 'error', title: 'Your role cannot perform this action' });
      return null;
    }
    const key = JSON.stringify([path, method, body]);
    if (pending.current.has(key)) return null;
    pending.current.add(key);
    try {
      const res = await fetch('/api/v1/' + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error('Request rejected');
      const result = await res.json();
      if (result?.success !== true) throw new Error('Update rejected');
      revision.current++;
      return result;
    } catch {
      addToast({
        type: 'error',
        title: 'Change could not be confirmed',
        message: 'Refresh the dashboard to check the current state before retrying.',
      });
      return null;
    } finally {
      pending.current.delete(key);
    }
  };

  const createProject = async (
    name: string,
    platform: Project['platform'],
    environment: Project['environment']
  ) => {
    const result = await mutate<Project>('project:create', 'projects', 'POST', {
      name,
      platform,
      environment,
    });
    const project = result?.data;
    if (!project?.id || !project.ingestionKey) return null;
    setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
    void recordAuditAction(
      'project:create',
      'project',
      project.id,
      `Created workspace ${name} (${platform}, ${environment})`
    );
    addToast({
      type: 'success',
      title: 'Project Created',
      message: `${name} is ready to receive telemetry.`,
    });
    return project;
  };

  const toggleProjectPause = async (id: string) => {
    const result = await mutate<Pick<Project, 'status'>>('project:pause', 'projects', 'PATCH', {
      id,
    });
    if (!result?.data?.status) return;
    const { status } = result.data;
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    void recordAuditAction('project:pause', 'project', id, `Project status changed to ${status}`);
    addToast({
      type: status === 'paused' ? 'warning' : 'success',
      title: status === 'paused' ? 'Service Ingestion Paused' : 'Service Ingestion Resumed',
    });
  };

  const rotateProjectKey = async (id: string, retainSecondary = true): Promise<boolean> => {
    const json = await mutate<{ newKey: string; secondaryKey: string | null }>(
      'project:create',
      'projects',
      'PATCH',
      { id, action: 'rotate-key', retainSecondary }
    );
    if (json?.data?.newKey) {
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
      recordAuditAction('project:rotate_key', 'project', id, 'Rotated project ingestion key');
      addToast({
        type: 'success',
        title: 'Ingestion Key Rotated',
        message: json.data.secondaryKey
          ? 'The previous key remains active as a secondary key.'
          : 'The previous key is no longer active.',
      });
      return true;
    }
    return false;
  };

  const updateProjectRotationPolicy = async (
    id: string,
    policy: {
      rotationSchedule: 'none' | 'daily' | 'weekly' | 'monthly' | '90days';
      autoRotate?: boolean;
    }
  ): Promise<boolean> => {
    const json = await mutate('project:create', 'projects', 'PATCH', {
      id,
      action: 'update-rotation-policy',
      ...policy,
    });
    if (json) {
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
        message:
          policy.rotationSchedule === 'none' || policy.autoRotate === false
            ? 'Automatic key rotation is off.'
            : `Ingestion key scheduled for automatic rotation: ${policy.rotationSchedule}.`,
      });
      return true;
    }
    return false;
  };

  const deleteProject = async (id: string) => {
    if (!(await mutate('project:delete', `projects?id=${encodeURIComponent(id)}`, 'DELETE')))
      return false;
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setSelectedProjectId((current) => (current === id ? 'all' : current));
    setRefresh((v) => v + 1);
    void recordAuditAction('project:delete', 'project', id, 'Deleted project');
    addToast({ type: 'info', title: 'Project Removed' });
    return true;
  };

  const updateIncident = async (id: string, status: 'resolved' | 'acknowledged') => {
    const permission = status === 'resolved' ? 'incident:resolve' : 'incident:acknowledge';
    if (!(await mutate(permission, 'incidents', 'PATCH', { id, status }))) return;
    setIncidents((prev) => prev.map((inc) => (inc.id === id ? { ...inc, status } : inc)));
    void recordAuditAction(permission, 'incident', id, `Marked incident ${id} as ${status}`);
    addToast({
      type: 'info',
      title: status === 'resolved' ? 'Incident Resolved' : 'Incident Acknowledged',
    });
  };
  const resolveIncident = (id: string) => updateIncident(id, 'resolved');
  const acknowledgeIncident = (id: string) => updateIncident(id, 'acknowledged');

  const toggleAlertRule = async (id: string) => {
    const result = await mutate<{ enabled: boolean }>('alert:manage', 'alerts/rules', 'PATCH', {
      id,
    });
    if (typeof result?.data?.enabled !== 'boolean') return;
    const { enabled } = result.data;
    setAlertRules((prev) => prev.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)));
    void recordAuditAction(
      'alert:manage',
      'alert_rule',
      id,
      `Alert rule ${enabled ? 'enabled' : 'paused'}`
    );
    addToast({ type: 'info', title: enabled ? 'Alert Rule Enabled' : 'Alert Rule Paused' });
  };

  const createAlertRule = async (rule: {
    name: string;
    signal: string;
    threshold: string;
    severity: AlertRule['severity'];
    duration: string;
  }) => {
    const json = await mutate<AlertRule>('alert:manage', 'alerts/rules', 'POST', {
      name: rule.name,
      metricTarget: rule.signal,
      condition: 'greater_than',
      threshold: rule.threshold,
      durationWindow: rule.duration,
      severity: rule.severity,
      projectId: selectedProjectId !== 'all' ? selectedProjectId : undefined,
    });
    if (!json?.data?.id) return false;
    setRefresh((v) => v + 1);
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
    return true;
  };

  const deleteAlertRule = async (id: string) => {
    if (!(await mutate('alert:manage', `alerts/rules?id=${encodeURIComponent(id)}`, 'DELETE')))
      return;
    setAlertRules((prev) => prev.filter((item) => item.id !== id));
    recordAuditAction('alert:delete', 'alert_rule', id, `Deleted alert rule ${id}`);
    addToast({
      type: 'info',
      title: 'Alert Rule Deleted',
      message: 'Rule removed from evaluation daemon.',
    });
  };

  const createSyntheticProbe = async (probe: {
    name: string;
    url: string;
    city: string;
    region: string;
  }) => {
    const json = await mutate<SyntheticProbe>('alert:manage', 'probes', 'POST', {
      ...probe,
      projectId: selectedProjectId !== 'all' ? selectedProjectId : undefined,
    });
    if (!json?.data?.id) return false;
    setRefresh((v) => v + 1);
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
    return true;
  };

  const deleteSyntheticProbe = async (id: string) => {
    if (!(await mutate('alert:manage', `probes?id=${encodeURIComponent(id)}`, 'DELETE'))) return;
    setProbes((prev) => prev.filter((item) => item.id !== id));
    recordAuditAction('probe:delete', 'synthetic_probe', id, `Deleted synthetic probe ${id}`);
    addToast({
      type: 'info',
      title: 'Probe Target Deleted',
      message: 'Endpoint removed from continuous synthetic monitoring.',
    });
  };

  const ingestCustomTelemetry = async (payload: {
    type: string;
    service: string;
    message: string;
    level: LogEntry['level'];
  }) => {
    const currentActiveProj =
      selectedProjectId === 'all' ? projects[0] : projects.find((p) => p.id === selectedProjectId);
    if (!currentActiveProj || !hasPermission(currentUser.role, 'project:create')) {
      addToast({ type: 'warning', title: 'Select a project with write access first' });
      return;
    }
    try {
      const res = await fetch('/api/v1/ingest/batch', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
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
                  },
                ]
              : undefined,
        }),
      });
      if (!res.ok || ((await res.json()).ingested ?? 0) <= 0) throw new Error('Event rejected');
      setRefresh((v) => v + 1);
      addToast({
        type: 'success',
        title: 'Telemetry Event Ingested',
        message: `${payload.level} event sent to ${currentActiveProj.name}`,
      });
    } catch {
      addToast({ type: 'error', title: 'Could not confirm telemetry ingestion' });
    }
  };

  const triggerSimulatedAnomaly = () => {
    void ingestCustomTelemetry({
      type: 'LatencySurge',
      service: 'core-api-gateway',
      message: '[Simulation] p95 latency exceeded 320ms threshold',
      level: 'WARN',
    });
  };

  const changeSandbox = async (action: 'seed' | 'purge') => {
    const seed = action === 'seed';
    if (!(await mutate(seed ? 'project:create' : 'project:delete', 'sandbox', 'POST', { action })))
      return;
    setIsSandboxMode(seed);
    setSelectedProjectId((current) =>
      seed ? 'proj-demo-sandbox' : current === 'proj-demo-sandbox' ? 'all' : current
    );
    setRefresh((v) => v + 1);
    addToast({ type: 'info', title: seed ? 'Demo Sandbox Activated' : 'Demo Sandbox Purged' });
  };
  const loadDemoSandbox = () => changeSandbox('seed');
  const purgeDemoSandbox = () => changeSandbox('purge');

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

  const lastScope = React.useRef(selectedProjectId);
  useEffect(() => {
    if (!pollEnabled) return;
    if (lastScope.current !== selectedProjectId) {
      lastScope.current = selectedProjectId;
      setLogs([]);
      setErrors([]);
      setWebVitals([]);
      setTraces([]);
      setIncidents([]);
      setAlertRules([]);
      setProbes([]);
      setMetrics([]);
    }
    let controller: AbortController | undefined;
    let disposed = false;
    let inFlight = false;
    let failed = false;
    const syncServerEvents = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      const token = revision.current;
      const request = new AbortController();
      controller = request;
      const timeout = setTimeout(() => request.abort(), 15000);
      try {
        const projParam =
          selectedProjectId !== 'all' ? `&projectId=${encodeURIComponent(selectedProjectId)}` : '';
        const res = await fetch(`/api/v1/telemetry/stream?limit=100${projParam}`, {
          signal: request.signal,
        });
        if (!res.ok) throw new Error('Stream unavailable');
        const json = await res.json();
        if (disposed || request.signal.aborted || token !== revision.current) return;
        if (!Array.isArray(json?.data?.projects)) throw new Error('Missing projects');
        failed = false;
        setIsSandboxMode(json.data.projects.some((p: Project) => p.id === 'proj-demo-sandbox'));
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
      } catch {
        if (!disposed && !failed) {
          failed = true;
          addToast({
            type: 'warning',
            title: 'Telemetry unavailable',
            message: isLive
              ? 'Displayed data may be stale. Retrying automatically.'
              : 'Resume live updates to retry.',
          });
        }
      } finally {
        clearTimeout(timeout);
        inFlight = false;
      }
    };
    void syncServerEvents();
    const interval = isLive ? setInterval(syncServerEvents, 3000) : undefined;
    if (isLive) document.addEventListener('visibilitychange', syncServerEvents);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', syncServerEvents);
      clearInterval(interval);
      controller?.abort();
    };
  }, [pollEnabled, isLive, selectedProjectId, refresh, addToast]);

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
