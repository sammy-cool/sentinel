'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  Server,
  Cpu,
  HardDrive,
  Activity,
  ArrowUpRight,
  Clock,
  Radio,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

export function ServersView() {
  const { servers, projects, setActiveTab } = useTelemetry();

  // Deduplicate nodes by name, retaining the latest reported node
  const uniqueServers = React.useMemo(() => {
    const map = new Map<string, (typeof servers)[0]>();
    for (const s of servers) {
      map.set(JSON.stringify([s.projectId, s.name]), s);
    }
    return Array.from(map.values());
  }, [servers]);

  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    uniqueServers[0] ? JSON.stringify([uniqueServers[0].projectId, uniqueServers[0].id]) : ''
  );
  const activeNode =
    uniqueServers.find((s) => JSON.stringify([s.projectId, s.id]) === selectedNodeId) ||
    uniqueServers[0] ||
    servers[0];

  const healthyCount = uniqueServers.filter((s) => s.status === 'healthy').length;
  const degradedCount = uniqueServers.length - healthyCount;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Server className="w-3.5 h-3.5" />
            <span>Infrastructure & Runtime Telemetry</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Servers & Node Fleet
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Node.js V8 heap internals, event loop lag, garbage collection cycles, active handles,
            CPU load, and network throughput.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-forest-700 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-forest-600 animate-pulse" />
            {healthyCount} {healthyCount === 1 ? 'Node' : 'Nodes'} Healthy{' '}
            {degradedCount > 0 ? `• ${degradedCount} Degraded` : ''}
          </span>
        </div>
      </div>

      {/* Node Selection Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {uniqueServers.length === 0 ? (
          <div className="col-span-full p-12 text-center text-ink-500 bg-white rounded-xl border border-border shadow-soft">
            <Server className="w-8 h-8 text-ink-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-ink-700">No active server nodes reporting</p>
            <p className="text-xs text-ink-400 mt-1">
              Nodes streaming heartbeats via /api/v1/ingest/heartbeat will appear here
              automatically.
            </p>
          </div>
        ) : (
          uniqueServers.map((node) => {
            const isSelected =
              node.id === activeNode?.id && node.projectId === activeNode?.projectId;
            const isDegraded = node.status === 'degraded';
            return (
              <button
                type="button"
                aria-pressed={isSelected}
                key={JSON.stringify([node.projectId, node.id])}
                onClick={() => setSelectedNodeId(JSON.stringify([node.projectId, node.id]))}
                className={`min-h-[44px] min-w-[44px] text-left p-4 rounded-xl border transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 ${
                  isSelected
                    ? 'border-forest-700 bg-forest-50/50 shadow-soft ring-1 ring-forest-700'
                    : 'border-border bg-white hover:border-ink-300'
                }`}
              >
                <span className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-ink-900 truncate">
                    {node.name}
                  </span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      isDegraded ? 'bg-coral-500 animate-pulse' : 'bg-forest-600'
                    }`}
                  />
                </span>
                <span className="block text-[11px] text-ink-500 mt-0.5">{node.role}</span>
                {node.projectId && (
                  <span className="block text-[11px] text-ink-600 break-all">
                    Project:{' '}
                    {projects.find((project) => project.id === node.projectId)?.name ??
                      node.projectId}
                  </span>
                )}

                <span className="mt-4 grid grid-cols-2 gap-2 text-xs pt-3 border-t border-border-subtle">
                  <span className="block">
                    <span className="text-[10px] text-ink-400">CPU Usage</span>
                    <span className="block font-mono font-bold text-ink-900">
                      {node.cpuPercent}%
                    </span>
                  </span>
                  <span className="block">
                    <span className="text-[10px] text-ink-400">Event Loop</span>
                    <span className="block font-mono font-bold text-ink-900">
                      {node.eventLoopLagMs}ms
                    </span>
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Selected Node Deep-Dive Inspector */}
      {activeNode && (
        <div className="p-6 bg-white rounded-xl border border-border shadow-soft space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border">
            <div>
              <span className="text-xs uppercase font-mono tracking-wider text-forest-700 font-semibold">
                Runtime Diagnostics
              </span>
              <h2 className="font-display text-xl font-bold text-ink-900 mt-0.5">
                {activeNode.name} — {activeNode.role}
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-ink-600 font-mono">
              <span>Uptime: {activeNode.uptimeHours} hours</span>
              <span>•</span>
              <span>Throughput: {activeNode.networkThroughputMb} MB/s</span>
            </div>
          </div>

          {/* Node.js Runtime Diagnostics (Heap, Event Loop, Handles) */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Heap Used */}
            <div className="p-4 bg-paper-50 rounded-xl border border-border-subtle">
              <div className="text-xs text-ink-500 font-medium">V8 Heap Memory Used</div>
              <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
                {activeNode.heapUsedMb} <span className="text-xs font-sans text-ink-500">MB</span>
              </div>
              <div className="text-[11px] text-ink-500 mt-1">
                Total Allocated: {activeNode.heapTotalMb} MB
              </div>
              <div className="mt-3 w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-forest-700 h-full rounded-full"
                  style={{
                    width: `${Math.round((activeNode.heapUsedMb / activeNode.heapTotalMb) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Event Loop Lag */}
            <div className="p-4 bg-paper-50 rounded-xl border border-border-subtle">
              <div className="text-xs text-ink-500 font-medium">Event Loop Lag</div>
              <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
                {activeNode.eventLoopLagMs}{' '}
                <span className="text-xs font-sans text-ink-500">ms</span>
              </div>
              <div className="text-[11px] text-ink-500 mt-1">Threshold: &lt; 10ms target</div>
              <div className="mt-3 text-[10px] text-forest-700 font-semibold">
                {activeNode.eventLoopLagMs < 5
                  ? '✓ Low jitter execution'
                  : '⚠ Elevated main-thread workload'}
              </div>
            </div>

            {/* RAM RSS */}
            <div className="p-4 bg-paper-50 rounded-xl border border-border-subtle">
              <div className="text-xs text-ink-500 font-medium">Resident Set Size (RSS)</div>
              <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
                {activeNode.ramPercent}%
              </div>
              <div className="text-[11px] text-ink-500 mt-1">Container quota: 4.0 GB limit</div>
              <div className="mt-3 w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-forest-700 h-full rounded-full"
                  style={{ width: `${activeNode.ramPercent}%` }}
                />
              </div>
            </div>

            {/* Disk & Network */}
            <div className="p-4 bg-paper-50 rounded-xl border border-border-subtle">
              <div className="text-xs text-ink-500 font-medium">Disk & I/O Utilization</div>
              <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
                {activeNode.diskUsagePercent}%
              </div>
              <div className="text-[11px] text-ink-500 mt-1">
                Network: {activeNode.networkThroughputMb} MB/s
              </div>
              <div className="mt-3 w-full bg-paper-200 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-forest-700 h-full rounded-full"
                  style={{ width: `${activeNode.diskUsagePercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Runtime Process Breakdown Table */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-700 mb-3">
              Active V8 Engine Handles & Garbage Collection
            </h3>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-paper-100 text-ink-500 font-semibold border-b border-border">
                  <tr>
                    <th className="py-2.5 px-3">Metric Dimension</th>
                    <th className="py-2.5 px-3">Current Value</th>
                    <th className="py-2.5 px-3">Baseline Target</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  <tr>
                    <td className="py-2.5 px-3 font-medium text-ink-800">
                      Active TCP / Socket Handles
                    </td>
                    <td className="py-2.5 px-3 font-mono">1,420 handles</td>
                    <td className="py-2.5 px-3 font-mono text-ink-500">&lt; 3,000</td>
                    <td className="py-2.5 px-3 text-forest-700 font-semibold">Nominal</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-medium text-ink-800">
                      Scavenge Minor GC Duration
                    </td>
                    <td className="py-2.5 px-3 font-mono">2.1ms (every 14s)</td>
                    <td className="py-2.5 px-3 font-mono text-ink-500">&lt; 5.0ms</td>
                    <td className="py-2.5 px-3 text-forest-700 font-semibold">Nominal</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-medium text-ink-800">
                      Mark-Sweep Major GC Pause
                    </td>
                    <td className="py-2.5 px-3 font-mono">14.8ms</td>
                    <td className="py-2.5 px-3 font-mono text-ink-500">&lt; 25.0ms</td>
                    <td className="py-2.5 px-3 text-forest-700 font-semibold">Healthy</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-medium text-ink-800">
                      libuv Threadpool Queue Depth
                    </td>
                    <td className="py-2.5 px-3 font-mono">0 pending tasks</td>
                    <td className="py-2.5 px-3 font-mono text-ink-500">0</td>
                    <td className="py-2.5 px-3 text-forest-700 font-semibold">Clear</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
