'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Database,
  Layers,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Shield,
  Activity,
} from 'lucide-react';

export function DatabaseView() {
  const { database, setActiveTab } = useTelemetry();

  const activeConns = database?.activeConnections ?? 0;
  const maxConns = database?.maxConnections ?? 1;
  const poolPercentage = Math.round((activeConns / Math.max(maxConns, 1)) * 100);

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Database className="w-3.5 h-3.5" />
            <span>Storage & Connection Pool Observability</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Database & Connection Pools
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            PostgreSQL query execution latency, transaction lock waiting times, connection pool
            saturation, and Redis cache hit ratios.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-forest-700 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-forest-600" />
            PostgreSQL 16 Cluster Nominal
          </span>
        </div>
      </div>

      {/* 3 Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Pool Saturation */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
          <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
            <span>Connection Pool Saturation</span>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                poolPercentage > 70
                  ? 'bg-coral-100 text-coral-800'
                  : 'bg-forest-100 text-forest-800'
              }`}
            >
              {poolPercentage}% Capacity
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-ink-900 tabular-nums">
              {database.activeConnections}
            </span>
            <span className="text-xs text-ink-500 font-mono">
              / {database.maxConnections} active clients
            </span>
          </div>
          <div className="mt-3 w-full bg-paper-200 h-2 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                poolPercentage > 70 ? 'bg-coral-500' : 'bg-forest-600'
              }`}
              style={{ width: `${poolPercentage}%` }}
            />
          </div>
          <div className="mt-2 text-[10px] text-ink-400 font-mono flex justify-between">
            <span>Idle in transaction: 2</span>
            <span>Pool wait time: 1.2ms</span>
          </div>
        </div>

        {/* Avg Query Time */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
          <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
            <span>Average Query Execution</span>
            <span className="text-[10px] text-forest-700 bg-forest-50 px-2 py-0.5 rounded font-semibold">
              p50 Optimal
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-ink-900 tabular-nums">
              {database.avgQueryTimeMs}
            </span>
            <span className="text-xs text-ink-500 font-sans">ms</span>
          </div>
          <div className="mt-3 pt-3 border-t border-border-subtle text-[11px] text-ink-500 flex justify-between">
            <span>98.6% queries under 10ms</span>
            <span className="font-mono text-ink-700">p99: 88ms</span>
          </div>
        </div>

        {/* Redis Cache Hit Ratio */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
          <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
            <span>Redis L1 Cache Hit Ratio</span>
            <span className="text-[10px] text-forest-700 bg-forest-50 px-2 py-0.5 rounded font-semibold">
              High Efficiency
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-ink-900 tabular-nums">
              {database.cacheHitRatio}%
            </span>
            <span className="text-xs text-forest-700 font-medium">Hit Rate</span>
          </div>
          <div className="mt-3 pt-3 border-t border-border-subtle text-[11px] text-ink-500 flex justify-between">
            <span>Evictions: 0 / sec</span>
            <span className="font-mono text-ink-700">Keys: 42,800</span>
          </div>
        </div>
      </div>

      {/* Slow Queries Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900">
              Slow Query Analyzer & Parameterized Trace Logs
            </h3>
            <p className="text-xs text-ink-500">
              Queries exceeding the 50ms slow-query threshold, scrubbed of raw sensitive parameter
              values.
            </p>
          </div>
          <span className="text-xs text-ink-500 font-mono">Top 3 by Total CPU Time</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-paper-100 text-ink-500 font-semibold border-b border-border">
              <tr>
                <th className="py-2.5 px-3">Sanitized SQL Statement</th>
                <th className="py-2.5 px-3">Avg Latency</th>
                <th className="py-2.5 px-3">Calls (1h)</th>
                <th className="py-2.5 px-3 text-right">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {!database?.slowQueries || database.slowQueries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-ink-500 font-sans">
                    <CheckCircle2 className="w-5 h-5 text-forest-600 mx-auto mb-1" />
                    <span>
                      No slow queries detected. Database execution times within nominal threshold
                      (&lt;50ms).
                    </span>
                  </td>
                </tr>
              ) : (
                database.slowQueries.map((sq, idx) => (
                  <tr key={idx} className="hover:bg-paper-50 transition-colors">
                    <td className="py-3 px-3 font-mono text-[11px] text-ink-900 max-w-md truncate">
                      <code>{sq.query}</code>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-coral-700">
                      {sq.durationMs}ms
                    </td>
                    <td className="py-3 px-3 font-mono text-ink-600">
                      {sq.calls.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sand-200 text-sand-500">
                        Add composite index
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
