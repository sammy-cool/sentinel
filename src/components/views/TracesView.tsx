'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { TraceSpan } from '@/types';
import {
  GitBranch,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ChevronRight,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';

export function TracesView() {
  const { trace, setActiveTab } = useTelemetry();
  const [selectedSpan, setSelectedSpan] = useState<TraceSpan>(trace);

  // Flatten trace spans with offsets for the waterfall
  const allSpans: TraceSpan[] = [trace, ...(trace.children || [])];
  const totalDuration = trace.durationMs;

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
            Follow a single distributed request from frontend fetch through API gateway, authentication middleware, PostgreSQL, and third-party payment gateways.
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

      {/* Trace Metadata Bar */}
      <div className="p-4 bg-white rounded-xl border border-border shadow-soft flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-ink-500 uppercase font-mono text-[10px]">Trace ID:</span>
          <span className="font-mono text-ink-900 font-semibold bg-paper-100 px-2 py-0.5 rounded border border-border">
            tr_3c2d1e0f9a8b
          </span>
          <span className="px-2 py-0.5 rounded bg-coral-100 text-coral-800 font-bold text-[10px]">
            504 Gateway Timeout
          </span>
        </div>

        <div className="flex items-center gap-4 text-ink-600 font-mono text-xs">
          <span>Duration: <strong className="text-ink-900">{totalDuration}ms</strong></span>
          <span>•</span>
          <span>Spans: <strong className="text-ink-900">{allSpans.length}</strong></span>
          <span>•</span>
          <span>Services: <strong className="text-ink-900">4 services</strong></span>
        </div>
      </div>

      {/* Waterfall Visualizer & Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Waterfall timeline chart */}
        <div className="lg:col-span-2 p-5 bg-white rounded-xl border border-border shadow-soft">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-semibold text-ink-900">
              Span Execution Timeline
            </h3>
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
                  className={`p-3 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-forest-700 bg-forest-50/50 shadow-2xs'
                      : 'border-border-subtle bg-paper-50/60 hover:bg-paper-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className={`w-2 h-2 rounded-full ${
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
              <h4 className="font-mono text-sm font-bold text-ink-900 mt-1 break-all">
                {selectedSpan.name}
              </h4>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <span className="text-[10px] uppercase font-mono text-ink-400">Span ID & Service</span>
                <div className="font-mono text-ink-900 mt-0.5 font-medium">
                  {selectedSpan.id} • {selectedSpan.service}
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-mono text-ink-400">Duration & Execution</span>
                <div className="font-mono text-ink-900 mt-0.5">
                  <strong>{selectedSpan.durationMs}ms</strong> (started at +{selectedSpan.startOffsetMs}ms)
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-mono text-ink-400">Semantic Attributes & Tags</span>
                <div className="mt-1 space-y-1.5">
                  {Object.entries(selectedSpan.tags).map(([k, v]) => (
                    <div
                      key={k}
                      className="p-2 bg-paper-50 rounded border border-border-subtle font-mono text-[11px] break-all"
                    >
                      <span className="text-forest-800 font-semibold">{k}:</span>{' '}
                      <span className={k.includes('error') ? 'text-coral-700 font-bold' : 'text-ink-800'}>
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-paper-100 rounded-lg border border-border-subtle text-[11px] text-ink-600">
            OpenTelemetry W3C Trace Context propagated across HTTP headers (<code>traceparent</code>).
          </div>
        </div>
      </div>
    </div>
  );
}
