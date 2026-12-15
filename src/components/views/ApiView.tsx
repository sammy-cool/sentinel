'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { ApiEndpointMetric } from '@/types';
import {
  Zap,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Play,
  Clock,
  Sparkles,
} from 'lucide-react';

function parseSpanEndpoint(root: any) {
  let method = root.tags?.['http.method'] || 'GET';
  let path = root.tags?.['http.route'] || root.tags?.['http.target'] || root.name || '';

  if (path.includes(' ')) {
    const parts = path.split(' ');
    if (['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(parts[0].toUpperCase())) {
      method = parts[0].toUpperCase();
      path = parts[1] || '/';
    }
  }
  return { method, path: path.startsWith('/') ? path : `/${path}` };
}

function formatEndpointMetric(e: any): ApiEndpointMetric {
  const sorted = [...e.durations].sort((a: number, b: number) => a - b);
  const reqs = Math.max(sorted.length, 1);
  const avg = Math.round(sorted.reduce((a: number, b: number) => a + b, 0) / reqs);
  const p95Idx = Math.min(Math.floor(reqs * 0.95), reqs - 1);
  const p99Idx = Math.min(Math.floor(reqs * 0.99), reqs - 1);
  const rawMethod = e.method.toUpperCase();
  const validMethod = (
    ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(rawMethod) ? rawMethod : 'GET'
  ) as ApiEndpointMetric['method'];

  return {
    method: validMethod,
    path: e.path,
    requests: reqs,
    avgLatency: avg,
    p95Latency: sorted[p95Idx] || avg,
    p99Latency: sorted[p99Idx] || avg,
    errorRate: Number(((e.errors / reqs) * 100).toFixed(2)),
    status2xx: Number(((e.status2xx / reqs) * 100).toFixed(1)),
    status4xx: Number(((e.status4xx / reqs) * 100).toFixed(1)),
    status5xx: Number(((e.status5xx / reqs) * 100).toFixed(1)),
  };
}

function recordTraceSpanEndpoint(map: Map<string, any>, root: any) {
  const { method, path } = parseSpanEndpoint(root);
  const key = `${method} ${path}`;
  const entry = map.get(key) || {
    method,
    path,
    durations: [] as number[],
    errors: 0,
    status2xx: 0,
    status4xx: 0,
    status5xx: 0,
  };

  entry.durations.push(root.durationMs ?? 0);
  const statusCode = Number(root.tags?.['http.status_code'] || 200);
  const isErr = root.status === 'error' || statusCode >= 400;
  if (isErr) {
    entry.errors += 1;
    if (statusCode >= 500) entry.status5xx += 1;
    else entry.status4xx += 1;
  } else {
    entry.status2xx += 1;
  }
  map.set(key, entry);
}

function aggregateTracesToEndpoints(traces: any[]): ApiEndpointMetric[] {
  const map = new Map<string, any>();
  for (const t of traces) {
    if (t.rootSpan) {
      recordTraceSpanEndpoint(map, t.rootSpan);
    }
  }
  return Array.from(map.values()).map(formatEndpointMetric);
}

export function ApiView() {
  const {
    apiEndpoints = [],
    traces = [],
    projects = [],
    selectedProjectId,
    ingestCustomTelemetry,
    addToast,
    isSandboxMode,
    loadDemoSandbox,
  } = useTelemetry();

  const currentProject = projects.find((p) => p.id === selectedProjectId);

  const dynamicEndpoints = React.useMemo(() => {
    const aggregated = aggregateTracesToEndpoints(traces);
    if (aggregated.length > 0) return aggregated;

    if (isSandboxMode && apiEndpoints.length > 0) {
      return apiEndpoints;
    }

    return [];
  }, [traces, isSandboxMode, apiEndpoints]);

  const [selection, setSelection] = useState('');
  const selectedEndpoint =
    dynamicEndpoints.find((ep) => `${ep.method} ${ep.path}` === selection) ?? dynamicEndpoints[0];
  const [testMethod, setTestMethod] = useState<string>('GET');
  const [testPath, setTestPath] = useState<string>('/api/v1/health');
  const [result, setResult] = useState<{
    status: string;
    latency: number;
    ok: boolean;
    path: string;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const handleRunApiTest = async () => {
    if (sending) return;
    if (!testPath.startsWith('/') || testPath.startsWith('//') || testPath.includes('\\')) {
      addToast({ type: 'error', title: 'Enter a relative path starting with a single slash' });
      return;
    }
    if (
      testMethod !== 'GET' &&
      !confirm(`Send a real ${testMethod} request to ${testPath}? This can change stored data.`)
    )
      return;
    setSending(true);
    const start = performance.now();
    let status = 'Request failed or timed out';
    let ok = false;
    const path = new URL(testPath, window.location.origin).pathname;
    try {
      const res = await fetch(testPath, {
        method: testMethod,
        mode: 'same-origin',
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
      });
      status = `${res.status} ${res.statusText}`.trim();
      ok = res.ok;
    } catch {
      addToast({ type: 'error', title: status });
    } finally {
      setSending(false);
    }
    const latency = Math.round(performance.now() - start);
    setResult({ path: `${testMethod} ${path}`, status, latency, ok });
    if (currentProject)
      ingestCustomTelemetry({
        type: 'ApiProbe',
        service: 'api-gateway',
        message: `HTTP ${testMethod} ${path} returned ${status} in ${latency}ms`,
        level: ok ? 'INFO' : 'ERROR',
      });
  };
  const methodColors: Record<string, string> = {
    GET: 'bg-forest-100 text-forest-800 border-forest-200',
    POST: 'bg-sand-200 text-sand-500 border-sand-300 font-bold',
    PUT: 'bg-paper-200 text-ink-800 border-border',
    DELETE: 'bg-coral-100 text-coral-800 border-coral-200',
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Zap className="w-3.5 h-3.5" />
            <span>Endpoint Health & Latency Distribution</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            API Performance
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Percentile response times (p50, p95, p99), HTTP status distribution, and slowest
            upstream service dependencies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-forest-700 bg-forest-50 border border-forest-200 px-3 py-1.5 rounded-lg">
            {traces.length} recent traces
          </span>
        </div>
      </div>

      {/* Top 3 Summary Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-border shadow-soft">
          <div className="text-xs text-ink-500 font-medium">Aggregated p95 Latency</div>
          <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
            {currentProject?.p95Latency ||
              (dynamicEndpoints.length > 0
                ? Math.round(
                    dynamicEndpoints.reduce((a, e) => a + e.p95Latency, 0) / dynamicEndpoints.length
                  )
                : 0)}{' '}
            <span className="text-xs font-sans text-ink-500">ms</span>
          </div>
          <div className="text-[11px] text-forest-700 mt-1 font-medium">
            Based on recent samples
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-border shadow-soft">
          <div className="text-xs text-ink-500 font-medium">HTTP Server Failure Rate</div>
          <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
            {currentProject?.errorRate !== undefined ? `${currentProject.errorRate}%` : '—'}
          </div>
          <div className="text-[11px] text-ink-500 mt-1 font-medium">
            {currentProject
              ? `Workspace status: ${currentProject.status}`
              : 'Select a project to see its error rate'}
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-border shadow-soft">
          <div className="text-xs text-ink-500 font-medium">Active Endpoints Instrumented</div>
          <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
            {dynamicEndpoints.length} Routes
          </div>
          <div className="text-[11px] text-ink-500 mt-1">
            {dynamicEndpoints.reduce((acc, e) => acc + e.requests, 0).toLocaleString()} requests
            sampled in current window
          </div>
        </div>
      </div>

      {/* Main Endpoints Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-ink-900">
              HTTP Endpoint Latency Percentiles
            </h3>
            <p className="text-xs text-ink-500">
              Click any endpoint row to inspect detailed status code breakdown and tracing links.
            </p>
          </div>
          <span className="text-xs text-ink-400 font-mono">Real-time aggregate</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-paper-100 text-ink-500 font-semibold border-b border-border">
              <tr>
                <th className="py-2.5 px-3">Method & Path</th>
                <th className="py-2.5 px-3">Total Calls</th>
                <th className="py-2.5 px-3">Avg Latency</th>
                <th className="py-2.5 px-3">p95</th>
                <th className="py-2.5 px-3">p99</th>
                <th className="py-2.5 px-3">Error %</th>
                <th className="py-2.5 px-3 text-right">HTTP Status Ratio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {!dynamicEndpoints || dynamicEndpoints.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-500 font-sans">
                    <CheckCircle2 className="w-5 h-5 text-forest-600 mx-auto mb-1" />
                    <span>
                      No active HTTP routes recorded for {currentProject?.name || 'this workspace'}.
                      Ingest spans or traces to view latency distributions.
                    </span>
                    {!isSandboxMode && loadDemoSandbox && (
                      <div className="mt-3">
                        <button
                          onClick={loadDemoSandbox}
                          className="px-3 py-1.5 rounded-lg bg-forest-50 border border-forest-200 text-forest-800 text-[11px] font-semibold hover:bg-forest-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                          <Sparkles className="w-3 h-3 text-forest-600" />
                          <span>Load Demo Routes</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                dynamicEndpoints.map((ep) => {
                  const isSelected = selectedEndpoint === ep;
                  return (
                    <tr
                      key={`${ep.method} ${ep.path}`}
                      onClick={() => setSelection(`${ep.method} ${ep.path}`)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-forest-50/70' : 'hover:bg-paper-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-3 flex items-center gap-2">
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                            methodColors[ep.method]
                          }`}
                        >
                          {ep.method}
                        </span>
                        <span className="font-mono font-semibold text-ink-900">{ep.path}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-ink-600">
                        {ep.requests.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-ink-900 font-medium">
                        {ep.avgLatency}ms
                      </td>
                      <td className="py-2.5 px-3 font-mono text-ink-900 font-semibold">
                        {ep.p95Latency}ms
                      </td>
                      <td className="py-2.5 px-3 font-mono text-ink-700">{ep.p99Latency}ms</td>
                      <td className="py-2.5 px-3 font-mono font-semibold">
                        <span className={ep.errorRate > 0.1 ? 'text-coral-600' : 'text-forest-700'}>
                          {ep.errorRate}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1 font-mono text-[11px]">
                          <span className="text-forest-700">{ep.status2xx}%</span>
                          <span className="text-ink-400">/</span>
                          <span className="text-coral-600">{ep.status5xx}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive API Tester Console */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-ink-900">
            Send an HTTP request
          </h3>
          <p className="text-xs text-ink-500">
            Requests run against this deployment. Select a project to log the result.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2">
          <select
            aria-label="HTTP method"
            value={testMethod}
            onChange={(e) => setTestMethod(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border bg-paper-50 text-xs font-mono font-semibold text-ink-800"
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
          </select>
          <input
            type="text"
            aria-label="Request path"
            value={testPath}
            onChange={(e) => setTestPath(e.target.value)}
            className="flex-1 px-3.5 py-2 rounded-lg border border-border text-xs font-mono text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
            placeholder="/api/v1/endpoint"
          />
          <button
            disabled={sending}
            onClick={handleRunApiTest}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Send Request</span>
          </button>
        </div>

        {result && (
          <div
            role="status"
            className={`p-3 break-all rounded-lg text-xs font-mono ${result.ok ? 'bg-forest-50 text-forest-900' : 'bg-coral-50 text-coral-800'}`}
          >
            {result.path} · {result.status} · {result.latency} ms
          </div>
        )}
      </div>
    </div>
  );
}
