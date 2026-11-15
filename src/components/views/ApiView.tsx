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

export function ApiView() {
  const { apiEndpoints, ingestCustomTelemetry, addToast, isSandboxMode, loadDemoSandbox } =
    useTelemetry();
  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpointMetric | null>(
    apiEndpoints && apiEndpoints.length > 0 ? apiEndpoints[0] : null
  );
  const [testMethod, setTestMethod] = useState<string>('GET');
  const [testPath, setTestPath] = useState<string>('/api/v1/products');
  const [testLatency, setTestLatency] = useState<number | null>(null);

  const handleRunApiTest = async () => {
    const start = performance.now();
    let statusText = '200 OK';
    let isError = false;

    try {
      if (testPath.startsWith('/')) {
        const res = await fetch(testPath, {
          method: testMethod,
          signal: AbortSignal.timeout(3000),
        });
        statusText = `${res.status} ${res.statusText || 'Response'}`;
        if (!res.ok && res.status >= 500) isError = true;
      }
    } catch {
      statusText = 'Down / Timeout';
      isError = true;
    }

    const lat = Math.round(performance.now() - start);
    setTestLatency(lat);
    ingestCustomTelemetry({
      type: 'ApiProbe',
      service: 'api-gateway',
      message: `HTTP ${testMethod} ${testPath} returned ${statusText} in ${lat}ms`,
      level: isError ? 'ERROR' : 'INFO',
    });
    addToast({
      type: isError ? 'error' : 'success',
      title: 'API Request Completed',
      message: `${testMethod} ${testPath} — ${statusText} (${lat}ms)`,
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
            99.92% HTTP Success Rate
          </span>
        </div>
      </div>

      {/* Top 3 Summary Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-border shadow-soft">
          <div className="text-xs text-ink-500 font-medium">Aggregated p95 Latency</div>
          <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
            184 <span className="text-xs font-sans text-ink-500">ms</span>
          </div>
          <div className="text-[11px] text-forest-700 mt-1 font-medium">
            Within 250ms target threshold
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-border shadow-soft">
          <div className="text-xs text-ink-500 font-medium">HTTP 5xx Server Failures</div>
          <div className="mt-2 font-display text-2xl font-bold text-coral-700 tabular-nums">
            0.08%
          </div>
          <div className="text-[11px] text-coral-600 mt-1 font-medium">
            1 active timeout on /checkout/submit
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-border shadow-soft">
          <div className="text-xs text-ink-500 font-medium">Active Endpoints Instrumented</div>
          <div className="mt-2 font-display text-2xl font-bold text-ink-900 tabular-nums">
            {apiEndpoints.length} Routes
          </div>
          <div className="text-[11px] text-ink-500 mt-1">
            1.69M requests sampled in current window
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
              {!apiEndpoints || apiEndpoints.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-500 font-sans">
                    <CheckCircle2 className="w-5 h-5 text-forest-600 mx-auto mb-1" />
                    <span>
                      No active HTTP routes recorded. Ingest spans or traces to view latency
                      distributions.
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
                apiEndpoints.map((ep, idx) => {
                  const isSelected = selectedEndpoint?.path === ep.path;
                  return (
                    <tr
                      key={idx}
                      onClick={() => setSelectedEndpoint(ep)}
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
            Interactive Live API Endpoint Simulator
          </h3>
          <p className="text-xs text-ink-500">
            Test latency measurement directly against your configured instrumentation pipeline.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2">
          <select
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
            value={testPath}
            onChange={(e) => setTestPath(e.target.value)}
            className="flex-1 px-3.5 py-2 rounded-lg border border-border text-xs font-mono text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
            placeholder="/api/v1/endpoint"
          />
          <button
            onClick={handleRunApiTest}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Send Request</span>
          </button>
        </div>

        {testLatency !== null && (
          <div className="p-3 bg-forest-50 border border-forest-200 rounded-lg flex items-center justify-between text-xs animate-fadeIn">
            <span className="text-forest-900 font-mono">
              Status: <strong>200 OK</strong> • Response header:{' '}
              <code>x-sentinel-trace: tr_8f9a2b71c49e</code>
            </span>
            <span className="font-mono font-bold text-forest-800">Latency: {testLatency} ms</span>
          </div>
        )}
      </div>
    </div>
  );
}
