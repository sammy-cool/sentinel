'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import {
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Zap,
  Globe,
  Server,
  Database,
  Shield,
  Layers,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Plus,
} from 'lucide-react';

function computeOverviewStats(projects: any[], selectedProject?: any) {
  if (selectedProject) {
    return {
      totalUptime: selectedProject.uptime,
      totalRequests: `${selectedProject.requestRate} req/s`,
      avgLatency: `${selectedProject.p95Latency}ms`,
      errorRate: `${selectedProject.errorRate}%`,
    };
  }
  if (projects.length === 0) {
    return {
      totalUptime: 100.0,
      totalRequests: '0 req/s',
      avgLatency: '0ms',
      errorRate: '0.00%',
    };
  }
  const uptime = Number(
    (projects.reduce((acc, p) => acc + (p.uptime || 100), 0) / projects.length).toFixed(2)
  );
  const requests = `${projects.reduce((acc, p) => acc + (p.requestRate || 0), 0)} req/s`;
  const latency = `${Math.round(projects.reduce((acc, p) => acc + (p.p95Latency || 0), 0) / projects.length)}ms`;
  const err = `${(projects.reduce((acc, p) => acc + (p.errorRate || 0), 0) / projects.length).toFixed(2)}%`;

  return {
    totalUptime: uptime,
    totalRequests: requests,
    avgLatency: latency,
    errorRate: err,
  };
}

const CHART_WIDTH = 720;
const CHART_HEIGHT = 140;

function computeChartPaths(metrics: any[]) {
  const safeMetrics =
    metrics.length > 0 ? metrics : [{ timestamp: '00:00', requests: 0, latency: 0, errorRate: 0 }];
  const maxReq = Math.max(...safeMetrics.map((m) => m.requests || 0), 3000);
  const stepX = safeMetrics.length > 1 ? CHART_WIDTH / (safeMetrics.length - 1) : CHART_WIDTH;

  const points = safeMetrics.map((m, i) => {
    const x = i * stepX;
    const y = CHART_HEIGHT - ((m.requests || 0) / maxReq) * (CHART_HEIGHT - 20) - 10;
    return `${x},${isNaN(y) ? CHART_HEIGHT - 10 : y}`;
  });
  const pathD = points.length > 0 ? `M ${points.join(' L ')}` : `M 0,${CHART_HEIGHT - 10}`;
  const areaD = `${pathD} L ${CHART_WIDTH},${CHART_HEIGHT} L 0,${CHART_HEIGHT} Z`;

  return { points, pathD, areaD, safeMetrics, maxReq, stepX };
}

interface MetricCardsProps {
  totalUptime: number;
  totalRequests: string;
  avgLatency: string;
  errorRate: string;
  timeRange: string;
  probesCount: number;
  errorsCount: number;
  activeIncidentsCount: number;
  onInvestigateErrors: () => void;
}

function OverviewMetricCards({
  totalUptime,
  totalRequests,
  avgLatency,
  errorRate,
  timeRange,
  probesCount,
  errorsCount,
  activeIncidentsCount,
  onInvestigateErrors,
}: MetricCardsProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
      {/* Card 1 */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-border shadow-soft card-hover relative overflow-hidden">
        <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
          <span>Overall Availability</span>
          <span className="flex items-center gap-1 text-[11px] text-forest-700 font-semibold px-1.5 py-0.5 rounded bg-forest-50">
            <CheckCircle2 className="w-3 h-3 text-forest-600" /> SLA met
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-2xl sm:text-3xl font-bold text-ink-900 tabular-nums">
            {totalUptime}%
          </span>
          <span className="text-xs text-forest-700 font-medium flex items-center">
            <ArrowUpRight className="w-3 h-3" /> 99.9% SLO
          </span>
        </div>
        <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] text-ink-500">
          <span>{probesCount > 0 ? `${probesCount} Probes Active` : 'Fleet Probes Active'}</span>
          <span className="font-mono text-ink-700">0 downtime</span>
        </div>
      </div>

      {/* Card 2 */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-border shadow-soft card-hover">
        <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
          <span>Throughput Volume</span>
          <span className="text-[11px] text-ink-600 font-mono bg-paper-100 px-1.5 py-0.5 rounded">
            {timeRange}
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-2xl sm:text-3xl font-bold text-ink-900 tabular-nums">
            {totalRequests}
          </span>
          <span className="text-xs text-forest-700 font-medium flex items-center">
            <ArrowUpRight className="w-3 h-3" /> Real-time
          </span>
        </div>
        <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] text-ink-500">
          <span>Rate: {totalRequests}</span>
          <span className="font-mono text-forest-700 font-semibold">100% Ingested</span>
        </div>
      </div>

      {/* Card 3 */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-border shadow-soft card-hover">
        <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
          <span>p95 API Latency</span>
          <span className="text-[11px] text-ink-600 font-mono bg-paper-100 px-1.5 py-0.5 rounded">
            Weighted
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-2xl sm:text-3xl font-bold text-ink-900 tabular-nums">
            {avgLatency}
          </span>
          <span className="text-xs text-forest-700 font-medium flex items-center">
            <ArrowUpRight className="w-3 h-3" /> Nominal
          </span>
        </div>
        <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] text-ink-500">
          <span>Target: &lt; 250ms</span>
          <span className="font-mono text-ink-700">{avgLatency} p95</span>
        </div>
      </div>

      {/* Card 4 */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-border shadow-soft card-hover">
        <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
          <span>HTTP Error Rate</span>
          <span
            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
              activeIncidentsCount > 0
                ? 'bg-coral-100 text-coral-800'
                : 'bg-forest-100 text-forest-800'
            }`}
          >
            {activeIncidentsCount > 0 ? `${activeIncidentsCount} Active Incident` : 'Nominal'}
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-2xl sm:text-3xl font-bold text-ink-900 tabular-nums">
            {errorRate}
          </span>
          <span className="text-xs text-ink-500 font-medium">5xx & 4xx errors</span>
        </div>
        <div className="mt-3 pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] text-ink-500">
          <span>{errorsCount} unhandled</span>
          <span
            className="font-mono text-coral-700 font-medium hover:underline cursor-pointer"
            onClick={onInvestigateErrors}
          >
            Investigate →
          </span>
        </div>
      </div>
    </div>
  );
}

function OverviewVitalsRow({
  webVitals,
  selectedProjectName,
  onConfigureRum,
}: {
  webVitals: any[];
  selectedProjectName?: string;
  onConfigureRum: () => void;
}) {
  if (webVitals.length === 0) {
    return (
      <div className="p-3 bg-paper-50 rounded-lg border border-border-subtle text-xs text-ink-600 flex items-center justify-between">
        <span>No Web Vitals captured for {selectedProjectName || 'this project'}.</span>
        <button onClick={onConfigureRum} className="text-forest-700 font-semibold hover:underline">
          Configure RUM →
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
      {webVitals.map((vital) => (
        <div
          key={vital.name}
          className="p-2.5 rounded-lg bg-paper-50 border border-border-subtle flex flex-col justify-between"
        >
          <div className="flex items-center justify-between text-[10px] text-ink-500 font-semibold">
            <span>{vital.name}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-forest-600" />
          </div>
          <div className="mt-1 font-display text-sm font-bold text-ink-900 tabular-nums">
            {vital.value}
            <span className="text-[10px] font-normal text-ink-500 ml-0.5 font-sans">
              {vital.unit}
            </span>
          </div>
          <div className="text-[9px] text-ink-400 font-mono mt-0.5 truncate">{vital.target}</div>
        </div>
      ))}
    </div>
  );
}

function OverviewActiveIncidentsCard({
  activeIncidents,
  onInvestigate,
}: {
  activeIncidents: any[];
  onInvestigate: () => void;
}) {
  return (
    <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-coral-600" />
            <h2 className="font-display text-base font-semibold text-ink-900">Active Incidents</h2>
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-coral-100 text-coral-800">
            {activeIncidents.length} Open
          </span>
        </div>

        <div className="mt-3 space-y-3">
          {activeIncidents.map((inc) => (
            <div
              key={inc.id}
              className="p-3 rounded-lg border border-coral-200 bg-coral-50/50 hover:bg-coral-50 transition-colors cursor-pointer"
              onClick={onInvestigate}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-coral-800">{inc.incidentNumber}</span>
                <span className="text-[10px] font-mono text-ink-500">{inc.startedAt}</span>
              </div>
              <h3 className="text-xs font-semibold text-ink-900 mt-1 leading-snug">{inc.title}</h3>
              <p className="text-[11px] text-ink-600 mt-1 line-clamp-2 leading-relaxed">
                {inc.summary}
              </p>
              <div className="mt-2.5 flex items-center justify-between text-[11px] pt-2 border-t border-coral-200/60">
                <span className="text-ink-600 font-medium">{inc.assignee}</span>
                <span className="text-coral-700 font-semibold">Investigate →</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <button
        onClick={onInvestigate}
        className="mt-4 w-full py-2 bg-paper-100 hover:bg-paper-200 text-ink-700 text-xs font-medium rounded-lg transition-colors text-center"
      >
        View Incident History & Post-Mortems
      </button>
    </div>
  );
}

function OverviewFleetMatrix({ servers, onViewAll }: { servers: any[]; onViewAll: () => void }) {
  return (
    <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="font-display text-lg text-ink-900 font-semibold">
            Fleet Health & Connected Services Matrix
          </h2>
          <p className="text-xs text-ink-500">
            Live operational health across distributed microservices and container nodes.
          </p>
        </div>
        <button
          onClick={onViewAll}
          className="text-xs text-forest-700 font-medium hover:underline flex items-center gap-1"
        >
          <span>View All Server Metrics</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {servers.map((node) => (
          <div
            key={node.id}
            className="p-3.5 rounded-xl border border-border bg-paper-50/70 hover:bg-paper-50 transition-colors"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-ink-900 truncate">{node.name}</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  node.status === 'healthy' ? 'bg-forest-600' : 'bg-coral-500'
                }`}
              />
            </div>
            <div className="text-[11px] text-ink-500 mt-0.5">{node.role}</div>

            {/* Resource Gauges */}
            <div className="mt-3 space-y-2 text-[11px]">
              <div>
                <div className="flex justify-between text-ink-600 mb-0.5">
                  <span>CPU Load</span>
                  <span className="font-mono tabular-nums">{node.cpuPercent}%</span>
                </div>
                <div className="w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      node.cpuPercent > 70 ? 'bg-coral-500' : 'bg-forest-600'
                    }`}
                    style={{ width: `${node.cpuPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-ink-600 mb-0.5">
                  <span>Memory RSS</span>
                  <span className="font-mono tabular-nums">{node.ramPercent}%</span>
                </div>
                <div className="w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-forest-600"
                    style={{ width: `${node.ramPercent}%` }}
                  />
                </div>
              </div>

              <div className="flex justify-between text-[10px] text-ink-400 pt-1 font-mono">
                <span>Loop lag: {node.eventLoopLagMs}ms</span>
                <span>Up: {node.uptimeHours}h</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewView() {
  const {
    projects,
    metrics,
    incidents,
    errors,
    webVitals,
    servers,
    probes = [],
    setActiveTab,
    triggerSimulatedAnomaly,
    selectedProjectId,
    timeRange,
    setOnboardingOpen,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();

  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const activeIncidents = incidents.filter((i) => i.status !== 'resolved');

  // Compute aggregate stats dynamically from real project fleet
  const { totalUptime, totalRequests, avgLatency, errorRate } = computeOverviewStats(
    projects,
    selectedProject
  );

  const { points, pathD, areaD, maxReq, stepX } = computeChartPaths(metrics);

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Editorial Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <span className="w-2 h-2 rounded-full bg-forest-600 animate-calm-pulse" />
            <span>Workspace Fleet Monitoring</span>
            <span className="text-ink-400">•</span>
            <span className="text-ink-500 font-normal">
              Scope:{' '}
              {selectedProject ? selectedProject.name : `All Applications (${projects.length})`}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1 tracking-tight">
            Workspace Overview
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Quiet, holistic observability across all distributed frontend clients, core APIs,
            databases, and container nodes.
          </p>
        </div>

        {/* Quick Header Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setActiveTab('ai')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-forest-200 bg-forest-50/70 text-forest-800 text-xs font-medium hover:bg-forest-100/80 transition-colors shadow-2xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-forest-700" />
            <span>AI SRE Assistant</span>
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-white text-ink-700 text-xs font-medium hover:bg-paper-100 transition-colors shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5 text-ink-500" />
            <span>Status Page</span>
          </button>
        </div>
      </div>

      {projects.length === 0 ? (
        <EmptyStateCard
          icon={Activity}
          title="Welcome to Sentinel Observability"
          description="No application workspaces connected yet. Create your first project workspace to generate ingestion credentials and start streaming traces, metrics, and logs."
          codeSnippet={`// 1. Install Sentinel Node SDK
npm install @sentinel/node

// 2. Initialize in your entrypoint (server.js / app.ts)
const sentinel = require('@sentinel/node');
sentinel.init({ dsn: 'http://localhost:3000' });`}
          primaryAction={{
            label: 'Register First Project',
            onClick: () => setOnboardingOpen?.(true),
            icon: Plus,
          }}
          onLoadDemo={loadDemoSandbox}
          showDemoButton={!isSandboxMode}
        />
      ) : (
        <>
          <OverviewMetricCards
            totalUptime={totalUptime}
            totalRequests={totalRequests}
            avgLatency={avgLatency}
            errorRate={errorRate}
            timeRange={timeRange}
            probesCount={probes.length}
            errorsCount={errors.length}
            activeIncidentsCount={activeIncidents.length}
            onInvestigateErrors={() => setActiveTab('errors')}
          />

          {/* Main Grid: Interactive Telemetry Chart + Active Incidents */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Request Throughput & Latency Trend Chart */}
            <div className="lg:col-span-2 p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-display text-lg text-ink-900 font-semibold">
                      Ingestion Throughput & Latency Curve
                    </h2>
                    <p className="text-xs text-ink-500">
                      Continuous real-time telemetry stream sampled at 10-minute granular windows.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1.5 text-forest-700 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-forest-600" />
                      Requests / sec
                    </span>
                    <span className="flex items-center gap-1.5 text-coral-600 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-coral-400" />
                      Anomaly Window (14:10)
                    </span>
                  </div>
                </div>

                {/* SVG Chart Container */}
                <div className="relative w-full h-[180px] bg-paper-50/50 rounded-lg p-2 border border-border-subtle overflow-hidden">
                  <svg
                    viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                    className="w-full h-full overflow-visible"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="reqGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1B5637" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#1B5637" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal reference lines */}
                    <line
                      x1="0"
                      y1="30"
                      x2={CHART_WIDTH}
                      y2="30"
                      stroke="#EAECE6"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1="0"
                      y1="80"
                      x2={CHART_WIDTH}
                      y2="80"
                      stroke="#EAECE6"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1="0"
                      y1="130"
                      x2={CHART_WIDTH}
                      y2="130"
                      stroke="#EAECE6"
                      strokeDasharray="3 3"
                    />

                    {/* Area under curve */}
                    <path d={areaD} fill="url(#reqGradient)" />

                    {/* Main line path */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#14422A"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Points on line */}
                    {metrics.map((m, idx) => {
                      const x = idx * stepX;
                      const y = CHART_HEIGHT - (m.requests / maxReq) * (CHART_HEIGHT - 20) - 10;
                      const isAnomaly = idx === 7;
                      return (
                        <g key={idx}>
                          <circle
                            cx={x}
                            cy={y}
                            r={isAnomaly ? 5 : 3}
                            fill={isAnomaly ? '#DF5626' : '#FFFFFF'}
                            stroke={isAnomaly ? '#DF5626' : '#14422A'}
                            strokeWidth="2"
                            className="transition-all cursor-pointer hover:r-6"
                            onMouseEnter={() => setHoveredPoint(idx)}
                            onMouseLeave={() => setHoveredPoint(null)}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Hover Tooltip Overlay */}
                  {hoveredPoint !== null && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-ink-900 text-white text-[11px] px-3 py-1.5 rounded-lg shadow-dropdown flex items-center gap-3 z-10 font-mono pointer-events-none">
                      <span>{metrics[hoveredPoint].timestamp} UTC</span>
                      <span className="text-forest-200">
                        {metrics[hoveredPoint].requests} req/s
                      </span>
                      <span className="text-coral-200">
                        {metrics[hoveredPoint].latency}ms latency
                      </span>
                      {metrics[hoveredPoint].errors > 0 && (
                        <span className="text-coral-300">{metrics[hoveredPoint].errors} errs</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Chart X-axis timestamps */}
                <div className="flex justify-between text-[11px] text-ink-400 font-mono mt-2 px-1">
                  {metrics
                    .filter((_, i) => i % 2 === 0)
                    .map((m, idx) => (
                      <span key={idx}>{m.timestamp}</span>
                    ))}
                </div>
              </div>

              {/* Quick Core Web Vitals Row */}
              <div className="mt-5 pt-4 border-t border-border-subtle">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-ink-700">
                    Core Web Vitals (Real User Experience)
                  </span>
                  <button
                    onClick={() => setActiveTab('rum')}
                    className="text-xs text-forest-700 font-medium hover:underline flex items-center gap-1"
                  >
                    <span>Full RUM View</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <OverviewVitalsRow
                  webVitals={webVitals}
                  selectedProjectName={selectedProject?.name}
                  onConfigureRum={() => setActiveTab('rum')}
                />
              </div>
            </div>

            {/* Right 1 Col: Active Incidents & Sentinel AI Spotlight */}
            <div className="space-y-4">
              <OverviewActiveIncidentsCard
                activeIncidents={activeIncidents}
                onInvestigate={() => setActiveTab('incidents')}
              />

              {/* AI RCA Snapshot */}
              <div className="p-4 bg-forest-900 text-paper-100 rounded-xl shadow-soft">
                <div className="flex items-center gap-2 text-xs text-forest-200 font-semibold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-forest-300" />
                  <span>Sentinel AI • Root Cause Synthesis</span>
                </div>
                <p className="text-xs text-paper-200 mt-2 leading-relaxed">
                  {activeIncidents.length > 0
                    ? `"${activeIncidents[0].title} in service ${activeIncidents[0].service}. Root cause identified with automated remediation plan ready."`
                    : `"${selectedProject ? selectedProject.name : 'Workspace'} operating nominally with zero anomalous latency cascades detected across current evaluation window."`}
                </p>
                <div className="mt-3 pt-3 border-t border-forest-800 flex items-center justify-between text-[11px]">
                  <span className="text-forest-300">
                    {activeIncidents.length > 0
                      ? 'Confidence: 94% (Telemetry Correlated)'
                      : 'Status: Optimal Performance'}
                  </span>
                  <button
                    onClick={() => setActiveTab('ai')}
                    className="text-white font-medium hover:underline flex items-center gap-1"
                  >
                    <span>Ask AI</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <OverviewFleetMatrix servers={servers} onViewAll={() => setActiveTab('servers')} />
        </>
      )}
    </div>
  );
}
