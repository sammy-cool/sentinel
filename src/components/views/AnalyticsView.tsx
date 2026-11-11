'use client';

import React from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import {
  BarChart3,
  TrendingUp,
  Layers,
  Clock,
  ArrowUpRight,
  Plus,
  Filter,
  Sparkles,
} from 'lucide-react';

export function AnalyticsView() {
  const { metrics, timeRange, addToast } = useTelemetry();

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analytical Time-Series & Query Engine</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Custom Dashboards & Analytics
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Multidimensional analytics powered by ClickHouse columnar aggregates. Build tailored dashboards for engineering and business stakeholders.
          </p>
        </div>

        <button
          onClick={() =>
            addToast({
              type: 'info',
              title: 'Custom Widget Added',
              message: 'Saved to Organization Default Dashboard.',
            })
          }
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Custom Widget</span>
        </button>
      </div>

      {/* Widget Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Widget 1: Telemetry Ingestion Rate */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
              <span>Ingested Telemetry Events</span>
              <span className="font-mono text-forest-700 font-semibold bg-forest-50 px-1.5 py-0.5 rounded">
                +18.4%
              </span>
            </div>
            <div className="mt-2 font-display text-3xl font-bold text-ink-900 tabular-nums">
              1,482,900
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Events collected across Browser RUM, Node SDK, and OTel Collectors.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-ink-500 flex justify-between font-mono">
            <span>Quota: 5.0M monthly</span>
            <span className="text-forest-700">29.6% used</span>
          </div>
        </div>

        {/* Widget 2: Session Concurrency */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
              <span>Concurrent User Sessions</span>
              <span className="font-mono text-forest-700 font-semibold bg-forest-50 px-1.5 py-0.5 rounded">
                Peak
              </span>
            </div>
            <div className="mt-2 font-display text-3xl font-bold text-ink-900 tabular-nums">
              8,420
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Active anonymous user sessions tracked with privacy-first masking.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-ink-500 flex justify-between font-mono">
            <span>Avg Session: 4m 12s</span>
            <span>Bounce: 18.2%</span>
          </div>
        </div>

        {/* Widget 3: Egress Bandwidth */}
        <div className="p-5 bg-white rounded-xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-ink-500 font-medium">
              <span>Telemetry Compression Ratio</span>
              <span className="font-mono text-forest-700 font-semibold bg-forest-50 px-1.5 py-0.5 rounded">
                ZSTD
              </span>
            </div>
            <div className="mt-2 font-display text-3xl font-bold text-ink-900 tabular-nums">
              6.8x
            </div>
            <p className="text-xs text-ink-600 mt-1">
              Columnar compression reduces long-term storage overhead.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border-subtle text-[11px] text-ink-500 flex justify-between font-mono">
            <span>Raw: 14.2 GB</span>
            <span className="text-forest-700">Compressed: 2.1 GB</span>
          </div>
        </div>
      </div>
    </div>
  );
}
