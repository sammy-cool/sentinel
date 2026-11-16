'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { TraceSpan } from '@/types';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import {
  GitBranch,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ChevronRight,
  ArrowUpRight,
  Sparkles,
  GitCommit,
} from 'lucide-react';

export function TracesView() {
  const { trace, traces, setActiveTab, setOnboardingOpen, isSandboxMode, loadDemoSandbox } =
    useTelemetry();

  const TRACE_CATALOG = React.useMemo(
    () => [
      {
        id: 'tr_3c2d1e0f9a8b',
        name: 'POST /checkout (Stripe Timeout)',
        service: 'order-service',
        status: '504 Gateway Timeout',
        isError: true,
        rootSpan: trace,
      },
      {
        id: 'tr_8f1a2b3c4d5e',
        name: 'GET /about (Static Page View)',
        service: 'morning-routine-sender',
        status: '200 OK',
        isError: false,
        rootSpan: {
          id: 'sp_about_01',
          name: 'HTTP GET /about',
          service: 'morning-routine-sender',
          durationMs: 42,
          startOffsetMs: 0,
          status: 'ok' as const,
          tags: {
            'http.method': 'GET',
            'http.target': '/about',
            'http.status_code': '200',
            'client.ip': '127.0.0.1',
            user_agent: 'Chrome/157.0.0.0',
            'content.type': 'text/html; charset=utf-8',
            'csp.enforced': 'true',
          },
          children: [
            {
              id: 'sp_about_02',
              name: 'express:middleware helmet',
              service: 'morning-routine-sender',
              durationMs: 4,
              startOffsetMs: 1,
              status: 'ok' as const,
              tags: { 'csp.directives': 'default-src, script-src, connect-src' },
            },
            {
              id: 'sp_about_03',
              name: 'fs:readFile public/about.html',
              service: 'morning-routine-sender',
              durationMs: 18,
              startOffsetMs: 6,
              status: 'ok' as const,
              tags: { 'file.bytes': '72707', 'fs.cache': 'hit' },
            },
            {
              id: 'sp_about_04',
              name: 'telemetry:sendBeacon /api/v1/ingest/events',
              service: 'browser-client',
              durationMs: 12,
              startOffsetMs: 28,
              status: 'ok' as const,
              tags: { event: 'Pageview: /about', endpoint: 'http://localhost:3000' },
            },
          ],
        },
      },
      {
        id: 'tr_9a7b5c3e1f0d',
        name: 'GET /api/catalog (Product Search)',
        service: 'ecom-production-store',
        status: '200 OK',
        isError: false,
        rootSpan: {
          id: 'sp_cat_01',
          name: 'HTTP GET /api/catalog',
          service: 'ecom-production-store',
          durationMs: 24,
          startOffsetMs: 0,
          status: 'ok' as const,
          tags: {
            'http.method': 'GET',
            'http.target': '/api/catalog',
            'http.status_code': '200',
            'db.pool.active': '8',
          },
          children: [
            {
              id: 'sp_cat_02',
              name: 'pg:query SELECT * FROM catalog_items',
              service: 'ecom-production-store',
              durationMs: 14,
              startOffsetMs: 3,
              status: 'ok' as const,
              tags: {
                'db.statement': 'SELECT * FROM catalog_items WHERE category = $1',
                'rows.returned': '24',
              },
            },
            {
              id: 'sp_cat_03',
              name: 'json:serialize',
              service: 'ecom-production-store',
              durationMs: 3,
              startOffsetMs: 18,
              status: 'ok' as const,
              tags: { 'payload.bytes': '8420' },
            },
          ],
        },
      },
    ],
    [trace]
  );

  const effectiveCatalog = React.useMemo(() => {
    if (traces && traces.length > 0) {
      return traces;
    }
    return isSandboxMode ? TRACE_CATALOG : [];
  }, [traces, TRACE_CATALOG, isSandboxMode]);

  const [activeTraceId, setActiveTraceId] = useState<string>(
    effectiveCatalog[0]?.id || (effectiveCatalog[0] as any)?.traceId || ''
  );

  React.useEffect(() => {
    if (effectiveCatalog.length > 0) {
      if (!effectiveCatalog.some((t: any) => (t.id || t.traceId) === activeTraceId)) {
        setActiveTraceId(effectiveCatalog[0].id || (effectiveCatalog[0] as any).traceId);
      }
    }
  }, [effectiveCatalog, activeTraceId]);

  const activeTraceItem =
    effectiveCatalog.find((t: any) => t.id === activeTraceId || t.traceId === activeTraceId) ||
    effectiveCatalog[0] ||
    null;

  const rootSpan: TraceSpan = React.useMemo(() => {
    return (
      activeTraceItem?.rootSpan || {
        id: 'sp_default',
        name: 'HTTP Request',
        service: 'api-gateway',
        durationMs: 1,
        startOffsetMs: 0,
        status: 'ok',
        tags: {},
        children: [],
      }
    );
  }, [activeTraceItem]);

  const [selectedSpan, setSelectedSpan] = useState<TraceSpan>(rootSpan);

  // Sync selected span when trace changes
  React.useEffect(() => {
    if (activeTraceItem?.rootSpan) {
      setSelectedSpan(activeTraceItem.rootSpan);
    }
  }, [activeTraceId, activeTraceItem]);

  // Recursively flatten trace tree with depth hierarchy for the waterfall
  const allSpans = React.useMemo(() => {
    function flatten(span: TraceSpan, depth = 0): Array<TraceSpan & { depth: number }> {
      if (!span) return [];
      const list: Array<TraceSpan & { depth: number }> = [{ ...span, depth }];
      if (Array.isArray(span.children)) {
        for (const child of span.children) {
          list.push(...flatten(child, depth + 1));
        }
      }
      return list;
    }
    return rootSpan ? flatten(rootSpan, 0) : [];
  }, [rootSpan]);

  const totalDuration = rootSpan?.durationMs || 1;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <GitBranch className="w-3.5 h-3.5" />
            <span>End-to-End Distributed Tracing</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Distributed Tracing Waterfall
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Follow a single distributed request from frontend fetch through API gateway,
            authentication middleware, PostgreSQL, and third-party payment gateways.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('ai')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-forest-200 bg-forest-50 text-forest-800 text-xs font-medium hover:bg-forest-100 transition-colors shadow-2xs self-start md:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5 text-forest-700" />
          <span>Explain Trace Anomaly with AI</span>
        </button>
      </div>

      {effectiveCatalog.length === 0 ? (
        <EmptyStateCard
          icon={GitCommit}
          title="No Distributed Traces Ingested"
          description="Sentinel automatically correlates OpenTelemetry traces across microservices using W3C traceparent headers. Start sending spans to view flame graphs, latency waterfalls, and database query timings."
          codeSnippet={`// Instrument Express / Fastify / Next.js
const { trace } = require('@sentinel/node');
await trace('order:checkout', async (span) => {
  // your business logic here
});`}
          primaryAction={{
            label: 'Quickstart SDK Integration',
            onClick: () => setOnboardingOpen?.(true),
          }}
          onLoadDemo={loadDemoSandbox}
          showDemoButton={!isSandboxMode}
        />
      ) : (
        <>
          {/* Trace Selector Pill Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {effectiveCatalog.map((tr: any) => (
              <button
                key={tr.id || tr.traceId}
                onClick={() => setActiveTraceId(tr.id || tr.traceId)}
                className={`px-3 py-2 rounded-lg text-xs font-mono font-medium border transition-all flex items-center gap-2 whitespace-nowrap ${
                  activeTraceId === (tr.id || tr.traceId)
                    ? 'bg-forest-800 text-white border-forest-900 shadow-2xs font-semibold'
                    : 'bg-white text-ink-700 border-border hover:bg-paper-100'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    tr.isError ? 'bg-coral-400 animate-pulse' : 'bg-forest-400'
                  }`}
                />
                <span>{tr.name}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded ${
                    activeTraceId === tr.id
                      ? 'bg-forest-900 text-forest-200'
                      : 'bg-paper-200 text-ink-600'
                  }`}
                >
                  {tr.service}
                </span>
              </button>
            ))}
          </div>

          {/* Trace Metadata Bar */}
          <div className="p-4 bg-white rounded-xl border border-border shadow-soft flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink-500 uppercase font-mono text-[10px]">
                Trace ID:
              </span>
              <span className="font-mono text-ink-900 font-semibold bg-paper-100 px-2 py-0.5 rounded border border-border">
                {activeTraceItem.id}
              </span>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  activeTraceItem.isError
                    ? 'bg-coral-100 text-coral-800'
                    : 'bg-forest-100 text-forest-800'
                }`}
              >
                {activeTraceItem.status}
              </span>
            </div>

            <div className="flex items-center gap-4 text-ink-600 font-mono text-xs">
              <span>
                Duration: <strong className="text-ink-900">{totalDuration}ms</strong>
              </span>
              <span>•</span>
              <span>
                Spans: <strong className="text-ink-900">{allSpans.length}</strong>
              </span>
              <span>•</span>
              <span>
                Services: <strong className="text-ink-900">4 services</strong>
              </span>
            </div>
          </div>

          {/* Waterfall Visualizer & Detail Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Waterfall timeline chart */}
            <div className="lg:col-span-2 p-5 bg-white rounded-xl border border-border shadow-soft">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-semibold text-ink-900">
                  Span Execution Timeline
                </h2>
                <span className="text-[11px] font-mono text-ink-400">0ms — {totalDuration}ms</span>
              </div>

              <div className="space-y-3">
                {allSpans.map((sp) => {
                  const leftPercent = (sp.startOffsetMs / totalDuration) * 100;
                  const widthPercent = Math.max((sp.durationMs / totalDuration) * 100, 3);
                  const isSelected = selectedSpan.id === sp.id;
                  const isError = sp.status === 'error';

                  return (
                    <div
                      key={sp.id}
                      onClick={() => setSelectedSpan(sp)}
                      style={{ marginLeft: `${Math.min(sp.depth * 14, 56)}px` }}
                      className={`p-3 rounded-lg border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-forest-700 bg-forest-50/50 shadow-2xs'
                          : 'border-border-subtle bg-paper-50/60 hover:bg-paper-100/70'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-1.5 truncate">
                          {sp.depth > 0 && (
                            <span className="text-ink-400 font-mono text-[10px] select-none">
                              └─
                            </span>
                          )}
                          <span
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              isError ? 'bg-coral-500 animate-pulse' : 'bg-forest-600'
                            }`}
                          />
                          <span className="font-mono font-semibold text-ink-900 truncate">
                            {sp.name}
                          </span>
                          <span className="text-[10px] text-ink-500 font-mono bg-paper-200 px-1.5 py-0.2 rounded">
                            {sp.service}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold ${
                            isError ? 'text-coral-700' : 'text-ink-900'
                          }`}
                        >
                          {sp.durationMs}ms
                        </span>
                      </div>

                      {/* Waterfall Bar Track */}
                      <div className="relative w-full h-2.5 bg-paper-200 rounded-full overflow-hidden mt-2">
                        <div
                          className={`absolute top-0 bottom-0 rounded-full transition-all duration-300 ${
                            isError ? 'bg-coral-500' : 'bg-forest-700'
                          }`}
                          style={{
                            left: `${leftPercent}%`,
                            width: `${widthPercent}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right 1 Col: Selected Span Tag Inspector */}
            <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between space-y-4">
              <div>
                <div className="pb-3 border-b border-border">
                  <span className="text-xs uppercase font-mono tracking-wider text-forest-700 font-bold">
                    Span Metadata & Semantic Tags
                  </span>
                  <h3 className="font-mono text-sm font-bold text-ink-900 mt-1 break-all">
                    {selectedSpan.name}
                  </h3>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-mono text-ink-400">
                      Span ID & Service
                    </span>
                    <div className="font-mono text-ink-900 mt-0.5 font-medium">
                      {selectedSpan.id} • {selectedSpan.service}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-mono text-ink-400">
                      Duration & Execution
                    </span>
                    <div className="font-mono text-ink-900 mt-0.5">
                      <strong>{selectedSpan.durationMs}ms</strong> (started at +
                      {selectedSpan.startOffsetMs}ms)
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-mono text-ink-400">
                      Semantic Attributes & Tags
                    </span>
                    <div className="mt-1 space-y-1.5">
                      {Object.entries(selectedSpan.tags).map(([k, v]) => (
                        <div
                          key={k}
                          className="p-2 bg-paper-50 rounded border border-border-subtle font-mono text-[11px] break-all"
                        >
                          <span className="text-forest-800 font-semibold">{k}:</span>{' '}
                          <span
                            className={
                              k.includes('error') ? 'text-coral-700 font-bold' : 'text-ink-800'
                            }
                          >
                            {v}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-paper-100 rounded-lg border border-border-subtle text-[11px] text-ink-600">
                OpenTelemetry W3C Trace Context propagated across HTTP headers (
                <code>traceparent</code>
                ).
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
