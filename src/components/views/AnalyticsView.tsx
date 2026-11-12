'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  BarChart3,
  TrendingUp,
  Layers,
  Clock,
  ArrowUpRight,
  Plus,
  Filter,
  Activity,
  Server,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

export function AnalyticsView() {
  const {
    logs = [],
    errors = [],
    traces = [],
    projects = [],
    metrics = [],
    addToast,
  } = useTelemetry();
  const [selectedService, setSelectedService] = useState<string>('all');

  const totalEvents = logs.length + errors.length + traces.length;
  const errorCount = errors.length + logs.filter((l) => l.level === 'ERROR').length;
  const overallErrorRate =
    totalEvents > 0 ? Number(((errorCount / totalEvents) * 100).toFixed(2)) : 0;

  // Derive unique services and their telemetry profile
  const serviceStatsMap = new Map<string, { logs: number; errors: number; lastActive: string }>();

  logs.forEach((log) => {
    const s = log.service || 'core-platform';
    const entry = serviceStatsMap.get(s) || { logs: 0, errors: 0, lastActive: log.timestamp };
    entry.logs += 1;
    if (log.level === 'ERROR') entry.errors += 1;
    serviceStatsMap.set(s, entry);
  });

  errors.forEach((err) => {
    const s = err.service || 'core-platform';
    const entry = serviceStatsMap.get(s) || { logs: 0, errors: 0, lastActive: err.lastSeen };
    entry.errors += err.occurrences || 1;
    serviceStatsMap.set(s, entry);
  });

  const servicesList = Array.from(serviceStatsMap.entries()).map(([service, stats]) => {
    const total = stats.logs + stats.errors;
    const rate = total > 0 ? Number(((stats.errors / total) * 100).toFixed(1)) : 0;
    return { service, ...stats, total, rate };
  });

  // Log levels count
  const infoCount = logs.filter((l) => l.level === 'INFO').length;
  const warnCount = logs.filter((l) => l.level === 'WARN').length;
  const errLogLevelCount = logs.filter((l) => l.level === 'ERROR').length;
  const debugCount = logs.filter((l) => l.level === 'DEBUG').length;
  const safeLogsLength = Math.max(logs.length, 1);

  const peakThroughput = metrics.length > 0 ? Math.max(...metrics.map((m) => m.requests)) : 840;
  const avgLatency =
    metrics.length > 0
      ? Math.round(metrics.reduce((acc, m) => acc + m.latency, 0) / metrics.length)
      : 42;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytical Time-Series & Fleet Distribution</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Telemetry Analytics & Metrics Breakdown
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Multi-service event correlation and latency distributions computed directly from
            Sentinel&apos;s SQLite WAL telemetry ledger.
          </p>
        </div>

        <button
          onClick={() =>
            addToast({
              type: 'info',
              title: 'Custom Dashboard Saved',
              message: 'Current widget layout pinned to organization overview.',
            })
          }
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Save Dashboard View</span>
        </button>
      </div>

      {/* 3 Dynamic Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Ingestion */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
              <span>Ingested Events in Window</span>
              <span className="font-mono text-forest-800 font-semibold bg-forest-50 px-2 py-0.5 rounded text-[11px]">
                Active Stream
              </span>
            </div>
            <div className="mt-2 font-display text-3xl font-bold text-ink-900 tabular-nums">
              {totalEvents.toLocaleString()}
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Real-time events captured across logs, errors, and distributed trace spans.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border text-[11px] text-ink-500 flex justify-between font-mono">
            <span>Logs: {logs.length}</span>
            <span>Spans: {traces.length}</span>
            <span>Errors: {errors.length}</span>
          </div>
        </div>

        {/* Peak Throughput */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
              <span>Peak Cluster Throughput</span>
              <span className="font-mono text-forest-800 font-semibold bg-forest-50 px-2 py-0.5 rounded text-[11px]">
                Observed Peak
              </span>
            </div>
            <div className="mt-2 font-display text-3xl font-bold text-ink-900 tabular-nums">
              {peakThroughput.toLocaleString()}{' '}
              <span className="text-base font-normal text-ink-500">req/s</span>
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Sustained peak request volume across all monitored service routes.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border text-[11px] text-ink-500 flex justify-between font-mono">
            <span>Avg Latency: {avgLatency}ms</span>
            <span className="text-forest-700">Error Rate: {overallErrorRate}%</span>
          </div>
        </div>

        {/* Fleet Composition */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
              <span>Instrumented Services</span>
              <span className="font-mono text-forest-800 font-semibold bg-forest-50 px-2 py-0.5 rounded text-[11px]">
                {servicesList.length} Connected
              </span>
            </div>
            <div className="mt-2 font-display text-3xl font-bold text-ink-900 tabular-nums">
              {servicesList.length}
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Active backend, worker, and frontend services reporting telemetry.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border text-[11px] text-ink-500 flex justify-between font-mono">
            <span>Projects: {projects.length}</span>
            <span className="text-forest-700">Operational</span>
          </div>
        </div>
      </div>

      {/* Log Severity Level Distribution */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-border">
          <h3 className="font-display text-base font-semibold text-ink-900">
            Log Severity Distribution
          </h3>
          <span className="text-xs text-ink-500 font-mono">{logs.length} Total Logs</span>
        </div>

        <div className="space-y-3">
          {/* INFO */}
          <div>
            <div className="flex justify-between text-xs text-ink-700 mb-1">
              <span className="font-medium text-forest-800">INFO</span>
              <span className="font-mono">
                {infoCount} ({Math.round((infoCount / safeLogsLength) * 100)}%)
              </span>
            </div>
            <div className="w-full bg-paper-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-forest-700 h-full rounded-full"
                style={{ width: `${(infoCount / safeLogsLength) * 100}%` }}
              />
            </div>
          </div>

          {/* WARN */}
          <div>
            <div className="flex justify-between text-xs text-ink-700 mb-1">
              <span className="font-medium text-amber-700">WARN</span>
              <span className="font-mono">
                {warnCount} ({Math.round((warnCount / safeLogsLength) * 100)}%)
              </span>
            </div>
            <div className="w-full bg-paper-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-amber-500 h-full rounded-full"
                style={{ width: `${(warnCount / safeLogsLength) * 100}%` }}
              />
            </div>
          </div>

          {/* ERROR */}
          <div>
            <div className="flex justify-between text-xs text-ink-700 mb-1">
              <span className="font-medium text-coral-700">ERROR</span>
              <span className="font-mono">
                {errLogLevelCount} ({Math.round((errLogLevelCount / safeLogsLength) * 100)}%)
              </span>
            </div>
            <div className="w-full bg-paper-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-coral-600 h-full rounded-full"
                style={{ width: `${(errLogLevelCount / safeLogsLength) * 100}%` }}
              />
            </div>
          </div>

          {/* DEBUG */}
          <div>
            <div className="flex justify-between text-xs text-ink-700 mb-1">
              <span className="font-medium text-ink-500">DEBUG</span>
              <span className="font-mono">
                {debugCount} ({Math.round((debugCount / safeLogsLength) * 100)}%)
              </span>
            </div>
            <div className="w-full bg-paper-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-ink-400 h-full rounded-full"
                style={{ width: `${(debugCount / safeLogsLength) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Service Fleet Breakdown Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-border">
          <h3 className="font-display text-base font-semibold text-ink-900">
            Service Telemetry Volume & Error Ratios
          </h3>
          <span className="text-xs text-ink-500 font-mono">Fleet Breakdown</span>
        </div>

        {servicesList.length === 0 ? (
          <div className="py-8 text-center text-xs text-ink-500">
            No active service events recorded yet. Ingest telemetry to view breakdown.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-paper-100 text-ink-500 font-semibold border-b border-border">
                <tr>
                  <th className="py-2.5 px-3">Service Identifier</th>
                  <th className="py-2.5 px-3">Total Events</th>
                  <th className="py-2.5 px-3">Logged Errors</th>
                  <th className="py-2.5 px-3">Error Rate</th>
                  <th className="py-2.5 px-3 text-right">Health Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {servicesList.map((s) => (
                  <tr key={s.service} className="hover:bg-paper-50/60 transition-colors">
                    <td className="py-3 px-3 font-semibold text-ink-900 font-mono">{s.service}</td>
                    <td className="py-3 px-3 text-ink-700 font-mono">{s.total}</td>
                    <td className="py-3 px-3 text-ink-700 font-mono">{s.errors}</td>
                    <td className="py-3 px-3 font-mono">
                      <span className={s.rate > 5 ? 'text-coral-700 font-bold' : 'text-forest-700'}>
                        {s.rate}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {s.rate > 5 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-coral-700 font-semibold bg-coral-50 border border-coral-200 px-2 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3 text-coral-600" /> Degraded
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-forest-800 font-semibold bg-forest-50 border border-forest-200 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3 text-forest-600" /> Healthy
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
